const asyncHandler = require("express-async-handler");
const fetch = require("node-fetch");
const { hasNetworkingAccess } = require("../middleware/subscriptionMiddleware");
const timing = require("../common/headshotTiming");

// Headshots are generated with Replicate's FLUX.1 Kontext professional
// headshot model. It takes one photo and returns one image, so a request
// starts several predictions (HEADSHOT_IMAGE_COUNT, default 4), cycling
// through the uploaded photos and varying the seed.
//
// Replicate removes API prediction data, including output files, about an
// hour after a prediction is created. The front end therefore copies finished
// images into Firebase Storage and saves those links in Firestore.
const REPLICATE_API_BASE = "https://api.replicate.com/v1";
const HEADSHOT_MODEL = "flux-kontext-apps/professional-headshot";
const MAX_IMAGE_COUNT = 8;
const MAX_PHOTOS = 4;
const CREATE_WAIT_SECONDS = 55; // Prefer: wait=N holds the request up to N seconds (max 60)
const POLL_WAIT_SECONDS = 10;
const REQUEST_TIMEOUT_MS = 70000;
// vercel.json allows 300 seconds. Return well before that with whatever finished.
const GENERATION_BUDGET_MS = 180000;
const STATUS_BUDGET_MS = 120000;
const START_GAP_MS = 1000;
const POLL_INTERVAL_MS = 1000;
const MAX_ATTEMPTS = 4; // initial attempt plus up to 3 retries
const RETRY_BASE_MS = 1000;
const MIN_START_TIME_MS = 5000;

// Prediction IDs are grouped into one run ID: "rpl-" + ids joined by "-".
const RUN_PREFIX = "rpl-";
const PREDICTION_ID = /^[a-z0-9]{10,64}$/;

// The uploaded photos live in this app's Firebase Storage bucket. Only pass
// URLs from there to Replicate.
const ALLOWED_STORAGE_BUCKETS = ["headshot-generator.appspot.com"];

// The form's style choices mapped to the model's background options
// (white, black, neutral, gray, office). The older "Astronaut" and
// "Futuristic" choices are still accepted for cached pages.
const BACKGROUND_MAP = {
	"professional headshot": "office",
	"office background": "office",
	"studio gray background": "gray",
	"white background": "white",
	"dark background": "black",
	astronaut: "black",
	futuristic: "black",
};

const GENDER_MAP = { male: "male", female: "female" };

// Log only the HTTP status or a safe error code. Never log raw errors or
// upstream messages, which may contain request URLs or credentials.
const logHeadshotError = (action, error, upstreamStatus) => {
	if (upstreamStatus && (upstreamStatus < 200 || upstreamStatus >= 300)) {
		console.error(`Headshot ${action} failed. HTTP status:`, upstreamStatus);
	} else {
		const code = error && (error.code || error.type || error.name);
		console.error(
			`Headshot ${action} failed. Error code:`,
			typeof code === "string" && /^[A-Za-z0-9_-]+$/.test(code)
				? code
				: "unknown"
		);
	}
};

class HeadshotError extends Error {
	constructor(status, message) {
		super(message);
		this.status = status;
	}
}

const getImageCount = () => {
	const parsed = parseInt(process.env.HEADSHOT_IMAGE_COUNT || "4", 10);
	if (!Number.isFinite(parsed)) return 4;
	return Math.min(MAX_IMAGE_COUNT, Math.max(1, parsed));
};

const replicateHeaders = (extra = {}) => ({
	Authorization: `Bearer ${process.env.REPLICATE_API_TOKEN || ""}`,
	"Content-Type": "application/json",
	...extra,
});

const fetchWithTimeout = (url, options = {}, timeout = REQUEST_TIMEOUT_MS) =>
	fetch(url, { ...options, timeout: Math.max(1, Math.ceil(timeout)) });

// Only URLs of photos in this app's Firebase Storage bucket are accepted.
const isAllowedPhotoUrl = (value) => {
	if (typeof value !== "string" || value.length > 2048) return false;
	let url;
	try {
		url = new URL(value);
	} catch (e) {
		return false;
	}
	if (url.protocol !== "https:") return false;
	const host = url.hostname.toLowerCase();
	if (host === "firebasestorage.googleapis.com") {
		const match = url.pathname.match(/^\/v0\/b\/([^/]+)\/o\/.+/);
		return Boolean(match && ALLOWED_STORAGE_BUCKETS.includes(decodeURIComponent(match[1])));
	}
	if (host === "storage.googleapis.com") {
		const bucket = url.pathname.split("/")[1];
		return ALLOWED_STORAGE_BUCKETS.includes(bucket);
	}
	return false;
};

const outputUrls = (prediction) => {
	const out = prediction && prediction.output;
	if (typeof out === "string") return [out];
	if (Array.isArray(out)) return out.filter((u) => typeof u === "string");
	return [];
};

const mapStatus = (status) => {
	if (status === "succeeded") return "succeeded";
	if (status === "failed" || status === "canceled") return "failed";
	if (status === "processing") return "running";
	return "queued";
};

const isFinished = (prediction) => {
	const status = mapStatus(prediction.status);
	return status === "succeeded" || status === "failed";
};

const parseRetryAfter = (value) => {
	if (value === null || value === undefined) return null;
	const text = String(value).trim();
	if (!text) return null;
	if (/^\d+(\.\d+)?$/.test(text)) return Number(text) * 1000;
	// HTTP-date, the other format allowed by the Retry-After header.
	if (/^[A-Za-z]{3},/.test(text)) {
		const date = Date.parse(text);
		if (Number.isFinite(date)) return Math.max(0, date - timing.now());
	}
	return null;
};

const retryDelay = async (response, attempt) => {
	const header = response.headers && typeof response.headers.get === "function"
		? response.headers.get("retry-after")
		: null;
	const fromHeader = parseRetryAfter(header);
	let body = null;
	try {
		body = await response.json();
	} catch (e) {
		// The body is optional; use the header or exponential backoff.
	}
	if (fromHeader !== null) return fromHeader;
	if (body && typeof body.retry_after === "number" && Number.isFinite(body.retry_after) && body.retry_after >= 0) {
		return body.retry_after * 1000;
	}
	return RETRY_BASE_MS * 2 ** (attempt - 1);
};

// Only HTTP 429 is retried: Replicate rejected that request, so retrying it
// does not create a duplicate (and separately billed) prediction.
const replicateRequest = async (url, buildOptions, deadline, failureMessage) => {
	for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
		const remaining = deadline - timing.now();
		if (remaining <= 0) {
			const error = new Error("Headshot time budget exceeded");
			error.code = "TIME_BUDGET";
			throw error;
		}
		const response = await fetchWithTimeout(url, buildOptions(remaining), Math.min(REQUEST_TIMEOUT_MS, remaining));
		if (response.status !== 429) return response;

		const error = new Error(failureMessage);
		error.upstreamStatus = 429;
		const delay = await retryDelay(response, attempt);
		if (attempt === MAX_ATTEMPTS || timing.now() + delay + MIN_START_TIME_MS > deadline) {
			error.stop = true;
			throw error;
		}
		await timing.sleep(delay);
	}
	throw new Error(failureMessage);
};

const waitSeconds = (maximum, remaining) =>
	Math.max(1, Math.min(maximum, Math.floor((remaining - 2000) / 1000)));

const startPrediction = async ({ photoUrl, gender, background, seed, deadline }) => {
	const response = await replicateRequest(
		`${REPLICATE_API_BASE}/models/${HEADSHOT_MODEL}/predictions`,
		(remaining) => ({
			method: "POST",
			headers: replicateHeaders({
				Prefer: `wait=${waitSeconds(CREATE_WAIT_SECONDS, remaining)}`,
				"Cancel-After": "5m",
			}),
			body: JSON.stringify({
				input: {
					input_image: photoUrl,
					gender,
					background,
					aspect_ratio: "1:1",
					output_format: "jpg",
					seed,
				},
			}),
		}),
		deadline,
		"Replicate prediction failed to start"
	);
	if (!response.ok) {
		const error = new Error("Replicate prediction failed to start");
		error.upstreamStatus = response.status;
		throw error;
	}
	const prediction = await response.json();
	if (!prediction || typeof prediction.id !== "string" || !PREDICTION_ID.test(prediction.id)) {
		throw new Error("Replicate returned no prediction ID");
	}
	return prediction;
};

const getPrediction = async (id, deadline) => {
	const response = await replicateRequest(
		`${REPLICATE_API_BASE}/predictions/${id}`,
		(remaining) => ({
			method: "GET",
			headers: replicateHeaders({ Prefer: `wait=${waitSeconds(POLL_WAIT_SECONDS, remaining)}` }),
		}),
		deadline,
		"Failed to fetch prediction"
	);
	if (!response.ok) {
		const error = new Error("Failed to fetch prediction");
		error.upstreamStatus = response.status;
		throw error;
	}
	return response.json();
};

// Combine several predictions into the workflow-run shape the headshot pages
// and the saved Firestore records already use.
const toRunShape = (predictions, { sampleUrls = [], gender = "", imageStyle = "", requestedCount = predictions.length } = {}) => {
	const input = { gender, image_style: imageStyle };
	sampleUrls.forEach((url, index) => {
		input[index === 0 ? "sample_image_url" : `sample_image_url_${index}`] = url;
	});

	const statuses = predictions.map((p) => mapStatus(p.status));
	const allDone = statuses.every((s) => s === "succeeded" || s === "failed");
	const images = predictions.flatMap((p) => (mapStatus(p.status) === "succeeded" ? outputUrls(p) : []));
	let status;
	if (!allDone) {
		status = statuses.includes("running") ? "running" : "queued";
	} else if (images.length === 0) {
		status = "failed";
	} else {
		status = images.length < requestedCount ? "partial" : "succeeded";
	}

	const times = (key) => predictions.map((p) => p[key]).filter(Boolean).sort();
	const created = times("created_at");
	const started = times("started_at");
	const completed = times("completed_at");

	return {
		// The optional suffix preserves the requested count for later status checks.
		id: RUN_PREFIX + predictions.map((p) => p.id).join("-") +
			(requestedCount > predictions.length ? "-of" + requestedCount : ""),
		requested_count: requestedCount,
		generated_count: images.length,
		status,
		created_at: created[0] || null,
		started_at: started[0] || null,
		ended_at: allDone && completed.length ? completed[completed.length - 1] : null,
		input,
		output: { face_generations: images },
		error: status === "failed" ? "Headshot generation failed." : null,
	};
};

// @desc    Whether the signed-in user may use headshots (subscription or admin)
// @route   GET /api/leap-ai/access
// @access  Private
const getHeadshotAccess = asyncHandler(async (req, res) => {
	const allowed = await hasNetworkingAccess(req.user);
	res.status(200).json({ allowed });
});

// @desc    Start a headshot generation
// @route   POST /api/leap-ai
// @access  Private, active subscription
const createHeadshots = asyncHandler(async (req, res) => {
	try {
		const input = (req.body && req.body.input) || {};
		const sampleUrls = [
			input.sample_image_url,
			input.sample_image_url_1,
			input.sample_image_url_2,
			input.sample_image_url_3,
		].filter((url) => typeof url === "string" && url.trim() !== "");

		if (sampleUrls.length === 0) {
			throw new HeadshotError(400, "Please upload at least one photo.");
		}
		if (sampleUrls.length > MAX_PHOTOS || !sampleUrls.every(isAllowedPhotoUrl)) {
			throw new HeadshotError(400, "Please upload your photos with the form on this page.");
		}

		const imageStyle = typeof input.image_style === "string" ? input.image_style.slice(0, 60) : "";
		const genderLabel = typeof input.gender === "string" ? input.gender.slice(0, 20) : "";
		const background = BACKGROUND_MAP[imageStyle.trim().toLowerCase()] || "office";
		const gender = GENDER_MAP[genderLabel.trim().toLowerCase()] || "none";

		const count = getImageCount();
		const jobs = [];
		for (let i = 0; i < count; i++) {
			jobs.push({
				photoUrl: sampleUrls[i % sampleUrls.length],
				gender,
				background,
				seed: Math.floor(Math.random() * 2147483647),
			});
		}

		const deadline = timing.now() + GENERATION_BUDGET_MS;
		const predictions = [];
		let firstError = null;

		// Generate one image at a time to avoid Replicate's rate limits.
		for (let i = 0; i < jobs.length; i++) {
			if (i > 0) {
				if (deadline - timing.now() <= START_GAP_MS + MIN_START_TIME_MS) break;
				await timing.sleep(START_GAP_MS);
			}
			if (i > 0 && deadline - timing.now() < MIN_START_TIME_MS) break;

			let prediction;
			try {
				prediction = await startPrediction({ ...jobs[i], deadline });
			} catch (error) {
				logHeadshotError("prediction start", error, error.upstreamStatus);
				if (!firstError) firstError = error;
				if (error.stop || error.code === "TIME_BUDGET") break;
				continue;
			}
			predictions.push(prediction);

			// Keep waiting for a prediction that outlasted the synchronous request
			// before starting the next one.
			while (!isFinished(prediction)) {
				if (deadline - timing.now() <= POLL_INTERVAL_MS + MIN_START_TIME_MS) break;
				await timing.sleep(POLL_INTERVAL_MS);
				try {
					const updated = await getPrediction(prediction.id, deadline);
					if (!updated || updated.id !== prediction.id) {
						throw new Error("Invalid prediction response");
					}
					prediction = updated;
					predictions[predictions.length - 1] = updated;
				} catch (error) {
					logHeadshotError("generation status", error, error.upstreamStatus);
					break;
				}
			}

			// If it is still running, save what exists. The detail page can poll
			// the remaining prediction later. Stop here to keep concurrency at one.
			if (!isFinished(prediction)) break;
		}

		if (predictions.length === 0) {
			const error = new Error("No headshot predictions started");
			error.upstreamStatus = firstError && firstError.upstreamStatus;
			throw error;
		}

		res.json(toRunShape(predictions, { sampleUrls, gender: genderLabel, imageStyle, requestedCount: count }));
	} catch (error) {
		if (error instanceof HeadshotError) {
			return res.status(error.status).json({ message: error.message });
		}
		logHeadshotError("generation", error, error.upstreamStatus);
		res.status(502).json({
			message: "Headshot generation failed, please try again.",
		});
	}
});

// @desc    Get headshot generation details
// @route   GET /api/leap-ai/runs/:workflow_run_id
// @access  Private, active subscription
const getHeadshotRunDetails = asyncHandler(async (req, res) => {
	let upstreamStatus;

	try {
		const { workflow_run_id } = req.params;
		const ids = workflow_run_id.startsWith(RUN_PREFIX)
			? workflow_run_id.slice(RUN_PREFIX.length).split("-")
			: [];
		let requestedCount = null;
		const countSuffix = ids.length > 1 && ids[ids.length - 1].match(/^of([1-8])$/);
		if (countSuffix) {
			requestedCount = Number(countSuffix[1]);
			ids.pop();
		}

		// Runs created with Leap's retired APIs can no longer be loaded.
		if (ids.length === 0 || ids.length > MAX_IMAGE_COUNT || !ids.every((id) => PREDICTION_ID.test(id))) {
			return res.status(410).json({
				message:
					"This headshot was created with the previous headshot service, which has been retired, so it can no longer be loaded.",
			});
		}

		const predictions = [];
		const deadline = timing.now() + STATUS_BUDGET_MS;
		let unfinished = false;
		for (const id of ids) {
			try {
				if (unfinished) throw Object.assign(new Error("Status time budget exceeded"), { code: "TIME_BUDGET" });
				predictions.push(await getPrediction(id, deadline));
			} catch (error) {
				upstreamStatus = error.upstreamStatus;
				if (error.upstreamStatus === 404) {
					// Replicate deletes API prediction data about an hour after creation.
					return res.status(410).json({
						message:
							"This headshot is no longer available from the image service. Please create a new headshot.",
					});
				}
				if (error.code === "TIME_BUDGET") {
					// Leave unread predictions pending so the frontend polls again
					// instead of saving an incomplete result as final.
					unfinished = true;
					predictions.push({ id, status: "processing", output: null });
					continue;
				}
				throw error;
			}
		}

		res.json(toRunShape(predictions, {
			requestedCount: Math.max(requestedCount || 0, predictions.length),
		}));
	} catch (error) {
		logHeadshotError("status", error, upstreamStatus);
		res.status(502).json({
			message: "Could not load headshot details, please try again.",
		});
	}
});


// Hosts that serve Replicate output files.
const isReplicateOutputUrl = (value) => {
	if (typeof value !== "string" || value.length > 2048) return false;
	let url;
	try {
		url = new URL(value);
	} catch (e) {
		return false;
	}
	if (url.protocol !== "https:") return false;
	const host = url.hostname.toLowerCase();
	return host === "replicate.delivery" || host.endsWith(".replicate.delivery");
};

// @desc    Stream a generated headshot so the browser can save it to Firebase
//          Storage (avoids cross-origin download limits)
// @route   GET /api/leap-ai/image?url=...
// @access  Private, active subscription
const proxyHeadshotImage = asyncHandler(async (req, res) => {
	const url = req.query && req.query.url;
	if (!isReplicateOutputUrl(url)) {
		return res.status(400).json({ message: "Invalid image URL." });
	}
	let upstreamStatus;
	try {
		const response = await fetchWithTimeout(url, { method: "GET", redirect: "follow" });
		upstreamStatus = response.status;
		if (!response.ok) {
			return res.status(404).json({ message: "Image is no longer available." });
		}
		const contentType = response.headers.get("content-type") || "image/jpeg";
		if (!/^image\/(jpeg|png|webp)$/.test(contentType)) {
			return res.status(502).json({ message: "Unexpected image type." });
		}
		const buffer = await response.buffer();
		res.set("Content-Type", contentType);
		res.set("Cache-Control", "private, max-age=300");
		return res.send(buffer);
	} catch (error) {
		logHeadshotError("image download", error, upstreamStatus);
		return res.status(502).json({ message: "Could not download the image." });
	}
});

module.exports = { createHeadshots, getHeadshotRunDetails, getHeadshotAccess, proxyHeadshotImage };
