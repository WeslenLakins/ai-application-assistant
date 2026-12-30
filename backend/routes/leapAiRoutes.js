const express = require("express");
const router = express.Router();
const {
	runLeapAiWorkflow,
	getWorkflowRunDetails,
	getHeadshotAccess,
} = require("../controllers/leapAiController");
const { protect } = require("../middleware/authMiddleware");
const {
	leapAiRunLimiter,
	leapAiStatusLimiter,
} = require("../middleware/rateLimitMiddleware");
const { requireHeadshotAccess } = require("../middleware/subscriptionMiddleware");

router.get("/access", protect, getHeadshotAccess);

router.post(
	"/",
	protect,
	requireHeadshotAccess,
	leapAiRunLimiter,
	runLeapAiWorkflow
);
router.get(
	"/runs/:workflow_run_id",
	protect,
	requireHeadshotAccess,
	leapAiStatusLimiter,
	getWorkflowRunDetails
);

module.exports = router;
