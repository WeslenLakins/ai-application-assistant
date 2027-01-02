const { rateLimit, ipKeyGenerator } = require("express-rate-limit");

// Basic rate limiting for paid third-party API endpoints (headshots, Hunter.io, OpenAI Realtime).
// Limits are counted per authenticated user, falling back to the client IP.
// Note: on serverless hosting the counters live in each instance's memory,
// so this is a basic safeguard rather than a strict global quota.
const createPaidApiLimiter = ({ windowMs, limit }) =>
	rateLimit({
		windowMs,
		limit,
		standardHeaders: "draft-7",
		legacyHeaders: false,
		keyGenerator: (req) =>
			req.user && req.user._id
				? "user:" + req.user._id
				: ipKeyGenerator(req.ip),
		message: {
			message: "Too many requests. Please wait a few minutes and try again.",
		},
	});

// Starting a headshot generation is expensive; keep the allowance modest.
const leapAiRunLimiter = createPaidApiLimiter({
	windowMs: 60 * 60 * 1000,
	limit: 10,
});

// Checking on a run's status is cheaper and is polled by the headshot page.
const leapAiStatusLimiter = createPaidApiLimiter({
	windowMs: 15 * 60 * 1000,
	limit: 120,
});

// Hunter.io domain searches.
const domainSearchLimiter = createPaidApiLimiter({
	windowMs: 15 * 60 * 1000,
	limit: 20,
});

// AI outreach email drafts.
const outreachLimiter = createPaidApiLimiter({
	windowMs: 15 * 60 * 1000,
	limit: 30,
});

// Minting OpenAI Realtime ephemeral client secrets (live voice sessions).
const interviewRealtimeLimiter = createPaidApiLimiter({
	windowMs: 60 * 60 * 1000,
	limit: 12,
});

// Text interview fallback turns and interview planning/evaluation.
const interviewTextLimiter = createPaidApiLimiter({
	windowMs: 15 * 60 * 1000,
	limit: 60,
});

// Public candidate screening endpoints (IP-keyed since candidates are unauthenticated).
const publicScreeningLimiter = createPaidApiLimiter({
	windowMs: 60 * 60 * 1000,
	limit: 30,
});

module.exports = {
	leapAiRunLimiter,
	leapAiStatusLimiter,
	domainSearchLimiter,
	outreachLimiter,
	interviewRealtimeLimiter,
	interviewTextLimiter,
	publicScreeningLimiter,
};
