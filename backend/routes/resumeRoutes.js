const express = require("express");
const { withDocumentErrors } = require("../middleware/documentErrorMiddleware");
const router = express.Router();
const {
	createResume,
	getResumes,
	getResumeById,
	updateResume,
} = require("../controllers/resumeController");

const { protect } = require("../middleware/authMiddleware");

router.route("/").post(withDocumentErrors(protect), createResume).get(withDocumentErrors(protect), getResumes);

router
	.route("/:id")
	.get(withDocumentErrors(protect), getResumeById)
	.put(withDocumentErrors(protect), updateResume);

module.exports = router;
