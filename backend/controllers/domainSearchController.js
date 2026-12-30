const asyncHandler = require("express-async-handler");
// Use the built-in fetch available on supported Node versions (Node 18+),
// and fall back to node-fetch otherwise.
let fetch = globalThis.fetch;

if (!fetch) {
	import("node-fetch")
		.then((module) => {
			fetch = module.default;
		})
		.catch((err) => console.error("Failed to load node-fetch", err));
}

// @desc    Search for domains using Hunter.io
// @route   POST /api/domain-search
// @access  Private
const domainSearch = asyncHandler(async (req, res) => {
	let upstreamStatus;

	try {
		const { domain, departments } = req.body;

		const API_URL = `https://api.hunter.io/v2/domain-search?domain=${domain}&required_field=full_name&limit=100&type=personal${
			departments ? `&department=${departments}` : ""
		}&api_key=${process.env.HUNTER_API_KEY}`;

		const hunterResponse = await fetch(API_URL);
		upstreamStatus = hunterResponse.status;

		if (!hunterResponse.ok) {
			throw new Error("Failed to fetch data from Hunter.io");
		}

		const hunterData = await hunterResponse.json();

		res.json(hunterData.data);
	} catch (error) {
		// Fetch errors can contain the request URL, which includes the API key.
		// Only log the HTTP status or a safe error code.
		if (upstreamStatus && (upstreamStatus < 200 || upstreamStatus >= 300)) {
			console.error("Hunter.io contact search failed. HTTP status:", upstreamStatus);
		} else {
			const code = error && (error.code || error.type || error.name);
			console.error(
				"Hunter.io contact search failed. Error code:",
				typeof code === "string" && /^[A-Za-z0-9_-]+$/.test(code)
					? code
					: "unknown"
			);
		}
		res.status(502).json({
			message: "Contact search failed, please try again.",
		});
	}
});

module.exports = { domainSearch };
