const asyncHandler = require("express-async-handler");
const { generateText } = require("../config/openai");
const { wrapController } = require("../middleware/documentErrorMiddleware");
const { buildResumeRevisionPrompt } = require("../common/documentPrompts");
const { validateEditedText, requireValidId } = require("../common/documentEdits");
const Resume = require("../models/resumeModel");
const User = require("../models/userModel");


// @desc    Create a new resume
// @route   POST /api/resumes
// @access  Private

const createResume = asyncHandler(async (req, res) => {
	const { jobTitle, company, location, jobDescription, currentResume } =
		(req.body || {});

	// Validation
	if (!jobTitle || !company || !location || !jobDescription || !currentResume) {
		res.status(400);
		throw new Error("Please fill in all fields");
	}

	// Get the user using the id in the token
	const user = await User.findById(req.user._id);

	// If the user is not found, throw an error
	if (!user) {
		res.status(404);
		throw new Error("User not found");
	}

	// Generate the prompt for the newResume to send to OpenAI.
	const prompt = buildResumeRevisionPrompt({ jobTitle, company, location, jobDescription, currentResume });

	// Generate the newResume using OpenAI.
	const newResume = await generateText(prompt);

	// Create a new resume with the user's id, jobTitle, company, location, jobDescription, currentResume, and newResume
	const resume = await Resume.create({
		user: req.user._id,
		jobTitle,
		company,
		location,
		jobDescription,
		currentResume,
		newResume,
	});

	// Return the created resume
	res.status(201).json(resume);
});

// @desc    Get all resumes
// @route   GET /api/resumes
// @access  Private

const getResumes = asyncHandler(async (req, res) => {
	// Get the user using the id in the token
	const user = await User.findById(req.user._id);

	// If the user is not found, throw an error
	if (!user) {
		res.status(401);
		throw new Error("User not found");
	}

	// Get all resumes for the user
	const resumes = await Resume.find({ user: req.user._id });

	// Return the resumes
	res.status(200).json(resumes);
});

// @desc    Get a resume by id
// @route   GET /api/resumes/:id
// @access  Private

const getResumeById = asyncHandler(async (req, res) => {
	// Get the user using the id in the token
	const user = await User.findById(req.user._id);

	// If the user is not found, throw an error
	if (!user) {
		res.status(401);
		throw new Error("User not found");
	}

	// Get the resume for the user
	const resume = await Resume.findById(req.params.id);

	// If the resume is not found, throw an error
	if (!resume) {
		res.status(404);
		throw new Error("Resume not found");
	}

	// If the user is not the owner of the resume, throw an error
	if (resume.user.toString() !== req.user._id.toString()) {
		res.status(401);
		throw new Error("You are not authorized to view this resume");
	}

	// Return the resume
	res.status(200).json(resume);
});

// @desc    Save the user's edits to a revised resume
// @route   PUT /api/resumes/:id
// @access  Private

const updateResume = asyncHandler(async (req, res) => {
	const user = await User.findById(req.user._id);
	if (!user) {
		res.status(401);
		throw new Error("User not found");
	}

	requireValidId(req, res, "Resume");
	const resume = await Resume.findById(req.params.id);
	if (!resume) {
		res.status(404);
		throw new Error("Resume not found");
	}
	if (resume.user.toString() !== req.user._id.toString()) {
		res.status(401);
		throw new Error("You are not authorized to edit this resume");
	}

	// Only the generated resume text can be edited.
	resume.newResume = validateEditedText(req.body && req.body.newResume, res, "resume");
	const updated = await resume.save();
	res.status(200).json(updated);
});

module.exports = wrapController({ createResume, getResumes, getResumeById, updateResume });
