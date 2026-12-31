const asyncHandler = require("express-async-handler");
const fetch = require("node-fetch");
const { hasNetworkingAccess } = require("../middleware/subscriptionMiddleware");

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

const fetchWithTimeout = (url, options = {}) =>
	fetch(url, { ...options, timeout: REQUEST_TIMEOUT_MS });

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

// Combine several predictions into the workflow-run shape the headshot pages
// and the saved Firestore records already use.
const toRunShape = (predictions, { sampleUrls = [], gender = "", imageStyle = "" } = {}) => {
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
	} else {
		status = images.length > 0 ? "succeeded" : "failed";
	}

	const times = (key) => predictions.map((p) => p[key]).filter(Boolean).sort();
	const created = times("created_at");
	const started = times("started_at");
	const completed = times("completed_at");

	return {
		id: RUN_PREFIX + predictions.map((p) => p.id).join("-"),
		status,
		created_at: created[0] || null,
		started_at: started[0] || null,
		ended_at: allDone && completed.length ? completed[completed.length - 1] : null,
		input,
		output: { face_generations: images },
		error: status === "failed" ? "Headshot generation failed." : null,
	};
};

const startPrediction = async ({ photoUrl, gender, background, seed }) => {
	const response = await fetchWithTimeout(
		`${REPLICATE_API_BASE}/models/${HEADSHOT_MODEL}/predictions`,
		{
			method: "POST",
			headers: replicateHeaders({
				Prefer: `wait=${CREATE_WAIT_SECONDS}`,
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
		}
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

		const results = await Promise.allSettled(jobs.map(startPrediction));
		const predictions = results.filter((r) => r.status === "fulfilled").map((r) => r.value);
		if (predictions.length === 0) {
			const failed = results.find((r) => r.status === "rejected");
			const error = new Error("No headshot predictions started");
			error.upstreamStatus = failed && failed.reason && failed.reason.upstreamStatus;
			throw error;
		}
		results.forEach((r) => {
			if (r.status === "rejected") {
				logHeadshotError("prediction start", r.reason, r.reason && r.reason.upstreamStatus);
			}
		});

		res.json(toRunShape(predictions, { sampleUrls, gender: genderLabel, imageStyle }));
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

		// Runs created with Leap's retired APIs can no longer be loaded.
		if (ids.length === 0 || ids.length > MAX_IMAGE_COUNT || !ids.every((id) => PREDICTION_ID.test(id))) {
			return res.status(410).json({
				message:
					"This headshot was created with the previous headshot service, which has been retired, so it can no longer be loaded.",
			});
		}

		const predictions = [];
		for (const id of ids) {
			const response = await fetchWithTimeout(`${REPLICATE_API_BASE}/predictions/${id}`, {
				method: "GET",
				headers: replicateHeaders({ Prefer: `wait=${POLL_WAIT_SECONDS}` }),
			});
			upstreamStatus = response.status;
			if (response.status === 404) {
				// Replicate deletes API prediction data about an hour after creation.
				return res.status(410).json({
					message:
						"This headshot is no longer available from the image service. Please create a new headshot.",
				});
			}
			if (!response.ok) {
				throw new Error("Failed to fetch prediction");
			}
			predictions.push(await response.json());
		}

		res.json(toRunShape(predictions));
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
