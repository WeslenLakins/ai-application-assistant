const express = require("express");
const { withDocumentErrors } = require("../middleware/documentErrorMiddleware");
const router = express.Router();
const {
	createScratchResume,
	getScratchResumes,
	getScratchResumeById,
	updateScratchResume,
} = require("../controllers/scratchResumeController");

const { protect } = require("../middleware/authMiddleware");

router
	.route("/")
	.post(withDocumentErrors(protect), createScratchResume)
	.get(withDocumentErrors(protect), getScratchResumes);

router
	.route("/:id")
	.get(withDocumentErrors(protect), getScratchResumeById)
	.put(withDocumentErrors(protect), updateScratchResume);

module.exports = router;
