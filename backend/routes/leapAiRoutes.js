const express = require("express");
const router = express.Router();
const {
	createHeadshots,
	getHeadshotRunDetails,
	getHeadshotAccess,
	proxyHeadshotImage,
} = require("../controllers/headshotController");
const { protect } = require("../middleware/authMiddleware");
const {
	leapAiRunLimiter,
	leapAiStatusLimiter,
} = require("../middleware/rateLimitMiddleware");
const { requireHeadshotAccess } = require("../middleware/subscriptionMiddleware");

router.get("/access", protect, getHeadshotAccess);
router.get("/image", protect, requireHeadshotAccess, leapAiStatusLimiter, proxyHeadshotImage);

router.post(
	"/",
	protect,
	requireHeadshotAccess,
	leapAiRunLimiter,
	createHeadshots
);
router.get(
	"/runs/:workflow_run_id",
	protect,
	requireHeadshotAccess,
	leapAiStatusLimiter,
	getHeadshotRunDetails
);

module.exports = router;
