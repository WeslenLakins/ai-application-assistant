const asyncHandler = require("express-async-handler");
const crypto = require("crypto");
const fetch = require("node-fetch");
const { hasNetworkingAccess } = require("../middleware/subscriptionMiddleware");

// Leap AI replaced its Workflows API (api.workflows.tryleap.ai, which no longer
// completes a TLS handshake) with the generations API at api.tryleap.ai/v1.
// Headshots use Leap's "headshot" preset, which takes 1-4 uploaded photos
// (file IDs) and returns one image per requested output.
const LEAP_API_BASE = "https://api.tryleap.ai/v1";
const HEADSHOT_MODEL = process.env.LEAPAI_HEADSHOT_MODEL || "leap/headshot@5";
// Images per headshot request (preset allows 1-4). Each image is billed.
const HEADSHOT_COUNT = Math.min(
	4,
	Math.max(1, parseInt(process.env.LEAPAI_HEADSHOT_COUNT || "4", 10) || 4)
);
const MAX_PHOTO_BYTES = 4 * 1024 * 1024; // Leap's limit for POST /v1/files
const MAX_PHOTOS = 4;
const REQUEST_TIMEOUT_MS = 30000;

// The uploaded photos live in this app's Firebase Storage bucket. Only fetch
// from there, so the endpoint cannot be used to make the server fetch
// arbitrary URLs.
const ALLOWED_STORAGE_BUCKETS = ["headshot-generator.appspot.com"];

// The three styles offered by the New Headshot form, mapped to the preset's
// backdrop options (corporate, executive, bright, office, outdoor, city, creative).
const STYLE_MAP = {
	"professional headshot": "corporate",
	astronaut: "creative",
	futuristic: "city",
};

// Log only the HTTP status or a safe error code. Never log raw errors or
// upstream messages, which may contain request URLs or credentials.
const logLeapAiError = (action, error, upstreamStatus) => {
	if (upstreamStatus && (upstreamStatus < 200 || upstreamStatus >= 300)) {
		console.error(`Leap AI ${action} failed. HTTP status:`, upstreamStatus);
	} else {
		const code = error && (error.code || error.type || error.name);
		console.error(
			`Leap AI ${action} failed. Error code:`,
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

const leapHeaders = (extra = {}) => ({
	"x-api-key": process.env.LEAPAI_API_KEY || "",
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

const sniffImageType = (buffer) => {
	if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
		return "image/jpeg";
	}
	if (
		buffer.length >= 8 &&
		buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47
	) {
		return "image/png";
	}
	if (
		buffer.length >= 12 &&
		buffer.toString("ascii", 0, 4) === "RIFF" &&
		buffer.toString("ascii", 8, 12) === "WEBP"
	) {
		return "image/webp";
	}
	return null;
};

// Download one uploaded photo from Firebase Storage.
const downloadPhoto = async (url) => {
	const response = await fetchWithTimeout(url, { redirect: "error" });
	if (!response.ok) {
		throw new HeadshotError(400, "One of your photos could not be read. Please upload them again.");
	}
	const buffer = await response.buffer();
	if (buffer.length > MAX_PHOTO_BYTES) {
		throw new HeadshotError(400, "Each photo must be 4 MB or smaller. Please upload smaller photos.");
	}
	const contentType = sniffImageType(buffer);
	if (!contentType) {
		throw new HeadshotError(400, "Photos must be JPG, PNG or WebP files.");
	}
	return { buffer, contentType };
};

// Upload a photo to Leap and return its file ID.
const uploadPhotoToLeap = async ({ buffer, contentType }, index) => {
	const extension = contentType.split("/")[1];
	const response = await fetchWithTimeout(
		`${LEAP_API_BASE}/files?filename=photo-${index + 1}.${extension}`,
		{
			method: "POST",
			headers: leapHeaders({ "Content-Type": contentType }),
			body: buffer,
		}
	);
	if (!response.ok) {
		const error = new Error("Leap file upload failed");
		error.upstreamStatus = response.status;
		throw error;
	}
	const data = await response.json();
	if (!data || typeof data.id !== "string" || !/^file_[0-9A-Za-z]{24}$/.test(data.id)) {
		throw new Error("Leap file upload returned no file ID");
	}
	return data.id;
};

// Turn a Leap generation into the workflow-run shape the headshot pages and
// the saved Firestore records already use.
const toLegacyRun = (generation, sampleUrls = [], labels = {}) => {
	const input = {
		gender: labels.gender || "",
		image_style: labels.imageStyle || "",
	};
	sampleUrls.forEach((url, index) => {
		input[index === 0 ? "sample_image_url" : `sample_image_url_${index}`] = url;
	});
	const outputs = Array.isArray(generation.output) ? generation.output : [];
	return {
		id: generation.id,
		status: generation.status,
		created_at: generation.created_at,
		started_at: generation.started_at || null,
		ended_at: generation.completed_at || null,
		input,
		output: {
			face_generations: outputs
				.map((item) => item && item.url)
				.filter((url) => typeof url === "string"),
		},
		error: generation.status === "failed" ? "Headshot generation failed." : null,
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
const runLeapAiWorkflow = asyncHandler(async (req, res) => {
	let upstreamStatus;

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
		const gender = typeof input.gender === "string" ? input.gender.slice(0, 20) : "";
		const style = STYLE_MAP[imageStyle.trim().toLowerCase()] || "corporate";

		const photos = await Promise.all(sampleUrls.map(downloadPhoto));
		const fileIds = [];
		for (let i = 0; i < photos.length; i++) {
			fileIds.push(await uploadPhotoToLeap(photos[i], i));
		}

		const response = await fetchWithTimeout(`${LEAP_API_BASE}/generations`, {
			method: "POST",
			headers: leapHeaders({
				"Content-Type": "application/json",
				"Idempotency-Key": crypto.randomUUID(),
			}),
			body: JSON.stringify({
				model: HEADSHOT_MODEL,
				input: { photos: fileIds, style, n: HEADSHOT_COUNT },
			}),
		});
		upstreamStatus = response.status;

		if (!response.ok) {
			throw new Error("Failed to call Leap AI API");
		}

		const generation = await response.json();
		res.json(toLegacyRun(generation, sampleUrls, { gender, imageStyle }));
	} catch (error) {
		if (error instanceof HeadshotError) {
			return res.status(error.status).json({ message: error.message });
		}
		logLeapAiError("headshot generation", error, error.upstreamStatus || upstreamStatus);
		res.status(502).json({
			message: "Headshot generation failed, please try again.",
		});
	}
});

// @desc    Get headshot generation details
// @route   GET /api/leap-ai/runs/:workflow_run_id
// @access  Private, active subscription
const getWorkflowRunDetails = asyncHandler(async (req, res) => {
	let upstreamStatus;

	try {
		const { workflow_run_id } = req.params;

		// Runs created with the retired Workflows API cannot be loaded any more.
		if (!/^gen_[0-9A-Za-z]{1,64}$/.test(workflow_run_id)) {
			return res.status(410).json({
				message:
					"This headshot was created with the previous headshot service, which has been retired, so it can no longer be loaded.",
			});
		}

		const response = await fetchWithTimeout(
			`${LEAP_API_BASE}/generations/${workflow_run_id}`,
			{ method: "GET", headers: leapHeaders() }
		);
		upstreamStatus = response.status;

		if (response.status === 404) {
			return res.status(404).json({ message: "Headshot not found." });
		}
		if (!response.ok) {
			throw new Error("Failed to fetch generation details");
		}

		const generation = await response.json();

		// Resolve the uploaded photo file IDs to links so the page can show them.
		const photoIds =
			generation.input && Array.isArray(generation.input.photos)
				? generation.input.photos.filter((id) => typeof id === "string" && /^file_[0-9A-Za-z]{24}$/.test(id))
				: [];
		const sampleUrls = await Promise.all(
			photoIds.slice(0, MAX_PHOTOS).map(async (id) => {
				try {
					const fileResponse = await fetchWithTimeout(`${LEAP_API_BASE}/files/${id}`, {
						method: "GET",
						headers: leapHeaders(),
					});
					if (!fileResponse.ok) return null;
					const file = await fileResponse.json();
					return typeof file.url === "string" ? file.url : null;
				} catch (e) {
					return null;
				}
			})
		);

		res.json(toLegacyRun(generation, sampleUrls.filter(Boolean)));
	} catch (error) {
		logLeapAiError("headshot status", error, upstreamStatus);
		res.status(502).json({
			message: "Could not load headshot details, please try again.",
		});
	}
});

module.exports = { runLeapAiWorkflow, getWorkflowRunDetails, getHeadshotAccess };
