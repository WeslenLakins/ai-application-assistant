const express = require("express");
const router = express.Router();
const { protect } = require("../middleware/authMiddleware");
const { requireSubscription } = require("../middleware/subscriptionMiddleware");
const {
	interviewRealtimeLimiter,
	interviewTextLimiter,
} = require("../middleware/rateLimitMiddleware");
const {
	listPracticeSessions,
	createPracticeSession,
	getPracticeSession,
	deletePracticeSession,
	createPracticeRealtimeSession,
	practiceTextTurn,
	completePracticeSession,
} = require("../controllers/interviewController");

const requirePracticeAccess = requireSubscription({
	tier: "individual",
	featureName: "AI Interview Practice",
});

router
	.route("/practice")
	.get(protect, requirePracticeAccess, listPracticeSessions)
	.post(protect, requirePracticeAccess, interviewTextLimiter, createPracticeSession);

router
	.route("/practice/:id")
	.get(protect, requirePracticeAccess, getPracticeSession)
	.delete(protect, requirePracticeAccess, deletePracticeSession);

router.post(
	"/practice/:id/realtime-session",
	protect,
	requirePracticeAccess,
	interviewRealtimeLimiter,
	createPracticeRealtimeSession
);

router.post(
	"/practice/:id/text-turn",
	protect,
	requirePracticeAccess,
	interviewTextLimiter,
	practiceTextTurn
);

router.post(
	"/practice/:id/complete",
	protect,
	requirePracticeAccess,
	interviewTextLimiter,
	completePracticeSession
);

module.exports = router;
