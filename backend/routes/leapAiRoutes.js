const express = require("express");
const router = express.Router();
const {
	runLeapAiWorkflow,
	getWorkflowRunDetails,
} = require("../controllers/leapAiController");
const { protect } = require("../middleware/authMiddleware");
const {
	leapAiRunLimiter,
	leapAiStatusLimiter,
} = require("../middleware/rateLimitMiddleware");

router.post("/", protect, leapAiRunLimiter, runLeapAiWorkflow);
router.get(
	"/runs/:workflow_run_id",
	protect,
	leapAiStatusLimiter,
	getWorkflowRunDetails
);

module.exports = router;
