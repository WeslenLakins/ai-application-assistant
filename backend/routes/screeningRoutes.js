const express = require("express");
const router = express.Router();
const { protect } = require("../middleware/authMiddleware");
const { requireSubscription } = require("../middleware/subscriptionMiddleware");
const {
	interviewRealtimeLimiter,
	interviewTextLimiter,
	publicScreeningLimiter,
} = require("../middleware/rateLimitMiddleware");
const {
	listCampaigns,
	suggestScreeningQuestions,
	createCampaign,
	getCampaignDetail,
	updateCampaign,
	deleteCampaign,
	getPublicCampaign,
	startPublicScreening,
	createPublicRealtimeSession,
	publicScreeningTextTurn,
	completePublicScreening,
} = require("../controllers/screeningController");

const requireEnterpriseScreening = requireSubscription({
	tier: "enterprise",
	featureName: "Business AI Screening",
});

// Enterprise owner endpoints
router
	.route("/campaigns")
	.get(protect, requireEnterpriseScreening, listCampaigns)
	.post(protect, requireEnterpriseScreening, interviewTextLimiter, createCampaign);

router.post(
	"/campaigns/suggest-questions",
	protect,
	requireEnterpriseScreening,
	interviewTextLimiter,
	suggestScreeningQuestions
);

router
	.route("/campaigns/:campaignId")
	.get(protect, requireEnterpriseScreening, getCampaignDetail)
	.patch(protect, requireEnterpriseScreening, updateCampaign)
	.delete(protect, requireEnterpriseScreening, deleteCampaign);

// Public candidate screening endpoints (invite-token & session-secret gated)
router.get("/public/:token", publicScreeningLimiter, getPublicCampaign);
router.post("/public/:token/start", publicScreeningLimiter, startPublicScreening);
router.post(
	"/public/:token/sessions/:sessionId/realtime-session",
	publicScreeningLimiter,
	interviewRealtimeLimiter,
	createPublicRealtimeSession
);
router.post(
	"/public/:token/sessions/:sessionId/text-turn",
	publicScreeningLimiter,
	interviewTextLimiter,
	publicScreeningTextTurn
);
router.post(
	"/public/:token/sessions/:sessionId/complete",
	publicScreeningLimiter,
	interviewTextLimiter,
	completePublicScreening
);

module.exports = router;
