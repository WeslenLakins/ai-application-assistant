const asyncHandler = require("express-async-handler");
const ScratchResume = require("../models/scratchResumeModel");
const User = require("../models/userModel");
const { generateText } = require("../config/openai");
const { wrapController } = require("../middleware/documentErrorMiddleware");
const { buildScratchResumePrompt } = require("../common/documentPrompts");
const { validateEditedText, requireValidId } = require("../common/documentEdits");


// Function to clean skills arrays and ensure they match the enum values
const mapSkillsToEnumValues = (skillsArray) => {
	const enumValues = [
		"Communication",
		"Teamwork",
		"Problem-solving",
		"Leadership",
		"Work ethic",
		"Adaptability",
		"Project management",
		"Analytical skills",
		"Technical proficiency",
		"Creativity",
		"Interpersonal skills",
		"Time management",
		"Critical thinking",
		"Customer service",
		"Attention to detail",
		"Organizational skills",
		"Flexibility",
		"Emotional intelligence",
		"Multitasking",
		"Negotiation",
		"Digital literacy",
		"Financial literacy",
		"Entrepreneurial skills",
		"Marketing",
		"Sales",
		"Language skills",
		"Coding",
		"Social media management",
		"SEO/SEM",
		"Data analysis",
		"Graphic design",
		"Networking",
		"Public speaking",
		"Writing and editing",
		"Research",
		"Teaching and training",
		"Cybersecurity",
		"Environmental awareness",
		"Legal compliance",
		"Risk management",
		"Strategic planning",
		"User experience (UX)",
		"Supply chain management",
		"Quality control",
		"Health and safety",
		"Machine learning/AI",
		"Blockchain",
		"Cloud computing",
		"Agile methodologies",
		"Sustainability",
	];

	return skillsArray
		.map((skill) => skill.replace(/^work\d/, "")) // Remove prefixes like "work1", "work2", etc.
		.map((skillName) =>
			enumValues.find(
				(enumValue) =>
					enumValue.replace(/ /g, "-").toLowerCase() ===
					skillName.replace(/ /g, "-").toLowerCase()
			)
		)
		.filter((skill) => skill); // Ensure only valid enum values are included
};

// @desc    Create a new scratch resume
// @route   POST /api/scratch-resumes
// @access  Private

const createScratchResume = asyncHandler(async (req, res) => {
	// Get the user using the id in the token
	const user = await User.findById(req.user._id);

	// If the user is not found, throw an error
	if (!user) {
		res.status(401);
		throw new Error("User not found");
	}

	// Get the form data from the request body
	const {
		jobTitle,
		company,
		location,
		jobDescription,
		firstName,
		lastName,
		email,
		phone,
		linkedInUrl,
		githubUrl,
		address,
		city,
		state,
		zip,
		school1,
		school1Location,
		school1StartDate,
		school1EndDate,
		school1Degree,
		school2,
		school2Location,
		school2StartDate,
		school2EndDate,
		school2Degree,
		school3,
		school3Location,
		school3StartDate,
		school3EndDate,
		school3Degree,
		work1Company,
		work1Location,
		work1StartDate,
		work1EndDate,
		work1Title,
		work1Skills,
		work2Company,
		work2Location,
		work2StartDate,
		work2EndDate,
		work2Title,
		work2Skills,
		work3Company,
		work3Location,
		work3StartDate,
		work3EndDate,
		work3Title,
		work3Skills,
		work4Company,
		work4Location,
		work4StartDate,
		work4EndDate,
		work4Title,
		work4Skills,
		work5Company,
		work5Location,
		work5StartDate,
		work5EndDate,
		work5Title,
		work5Skills,
	} = req.body || {};

	if (!jobTitle || !company || !location || !jobDescription) {
		res.status(400);
		throw new Error("Please fill in all required fields");
	}
	const skills = [work1Skills, work2Skills, work3Skills, work4Skills, work5Skills];
	if (skills.some((list) => !Array.isArray(list) || list.some((skill) => typeof skill !== "string"))) {
		res.status(400);
		throw new Error("Work experience skills must be lists of text values");
	}

	// Clean the skills arrays
	const cleanedWork1Skills = mapSkillsToEnumValues(work1Skills);
	const cleanedWork2Skills = mapSkillsToEnumValues(work2Skills);
	const cleanedWork3Skills = mapSkillsToEnumValues(work3Skills);
	const cleanedWork4Skills = mapSkillsToEnumValues(work4Skills);
	const cleanedWork5Skills = mapSkillsToEnumValues(work5Skills);

	// Generate the prompt to send to OpenAI.
	const prompt = buildScratchResumePrompt({
		jobTitle, company, location, jobDescription,
		firstName, lastName, email, phone, linkedInUrl, githubUrl, address, city, state, zip,
		school1, school1Location, school1StartDate, school1EndDate, school1Degree,
		school2, school2Location, school2StartDate, school2EndDate, school2Degree,
		school3, school3Location, school3StartDate, school3EndDate, school3Degree,
		work1Company, work1Location, work1StartDate, work1EndDate, work1Title, work1Skills: cleanedWork1Skills,
		work2Company, work2Location, work2StartDate, work2EndDate, work2Title, work2Skills: cleanedWork2Skills,
		work3Company, work3Location, work3StartDate, work3EndDate, work3Title, work3Skills: cleanedWork3Skills,
		work4Company, work4Location, work4StartDate, work4EndDate, work4Title, work4Skills: cleanedWork4Skills,
		work5Company, work5Location, work5StartDate, work5EndDate, work5Title, work5Skills: cleanedWork5Skills,
	});

	// Generate the newResume using OpenAI.
	const resume = await generateText(prompt);

	// Create a new resume with the user's id, jobTitle, company, location, jobDescription, and resume
	const scratchResume = await ScratchResume.create({
		user: req.user._id,
		jobTitle,
		company,
		location,
		jobDescription,
		firstName,
		lastName,
		email,
		phone,
		linkedInUrl,
		githubUrl,
		address,
		city,
		state,
		zip,
		school1,
		school1Location,
		school1StartDate,
		school1EndDate,
		school1Degree,
		school2,
		school2Location,
		school2StartDate,
		school2EndDate,
		school2Degree,
		school3,
		school3Location,
		school3StartDate,
		school3EndDate,
		school3Degree,
		work1Company,
		work1Location,
		work1StartDate,
		work1EndDate,
		work1Title,
		work1Skills: cleanedWork1Skills, // Updated to use cleaned skills
		work2Company,
		work2Location,
		work2StartDate,
		work2EndDate,
		work2Title,
		work2Skills: cleanedWork2Skills, // Updated
		work3Company,
		work3Location,
		work3StartDate,
		work3EndDate,
		work3Title,
		work3Skills: cleanedWork3Skills, // Updated
		work4Company,
		work4Location,
		work4StartDate,
		work4EndDate,
		work4Title,
		work4Skills: cleanedWork4Skills, // Updated
		work5Company,
		work5Location,
		work5StartDate,
		work5EndDate,
		work5Title,
		work5Skills: cleanedWork5Skills, // Updated
		scratchResume: resume,
	});

	// Return the created scratch resume
	res.status(201).json(scratchResume);
});

// @desc    Get all scratch resumes
// @route   GET /api/scratch-resumes
// @access  Private

const getScratchResumes = asyncHandler(async (req, res) => {
	// Get the user using the id in the token
	const user = await User.findById(req.user._id);

	// If the user is not found, throw an error
	if (!user) {
		res.status(401);
		throw new Error("User not found");
	}

	// Get all scratch resumes for the user
	const scratchResumes = await ScratchResume.find({ user: req.user._id });

	// Return the scratch resumes
	res.status(200).json(scratchResumes);
});

// @desc    Get a scratch resume by id
// @route   GET /api/scratch-resumes/:id
// @access  Private

const getScratchResumeById = asyncHandler(async (req, res) => {
	// Get the user using the id in the token
	const user = await User.findById(req.user._id);

	// If the user is not found, throw an error
	if (!user) {
		res.status(401);
		throw new Error("User not found");
	}

	// Get the scratch resume for the user
	const scratchResume = await ScratchResume.findById(req.params.id);

	// If the scratch resume is not found, throw an error
	if (!scratchResume) {
		res.status(404);
		throw new Error("Scratch resume not found");
	}

	// If the user is not the owner of the scratch resume, throw an error
	if (scratchResume.user.toString() !== req.user._id.toString()) {
		res.status(401);
		throw new Error("You are not authorized to view this scratch resume");
	}

	// Return the scratch resume
	res.status(200).json(scratchResume);
});

// @desc    Save the user's edits to a scratch resume
// @route   PUT /api/scratch-resumes/:id
// @access  Private

const updateScratchResume = asyncHandler(async (req, res) => {
	const user = await User.findById(req.user._id);
	if (!user) {
		res.status(401);
		throw new Error("User not found");
	}

	requireValidId(req, res, "Scratch resume");
	const scratchResume = await ScratchResume.findById(req.params.id);
	if (!scratchResume) {
		res.status(404);
		throw new Error("Scratch resume not found");
	}
	if (scratchResume.user.toString() !== req.user._id.toString()) {
		res.status(401);
		throw new Error("You are not authorized to edit this scratch resume");
	}

	// Only the generated resume text can be edited.
	scratchResume.scratchResume = validateEditedText(req.body && req.body.scratchResume, res, "resume");
	const updated = await scratchResume.save();
	res.status(200).json(updated);
});

module.exports = wrapController({
	createScratchResume,
	getScratchResumes,
	getScratchResumeById,
	updateScratchResume,
});
