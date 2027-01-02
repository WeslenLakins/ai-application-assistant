const mongoose = require("mongoose");

const transcriptTurnSchema = new mongoose.Schema(
	{
		speaker: {
			type: String,
			enum: ["interviewer", "candidate"],
			required: true,
		},
		text: {
			type: String,
			required: true,
			trim: true,
		},
		timestamp: {
			type: Date,
			default: Date.now,
		},
	},
	{ _id: false }
);

const plannedQuestionSchema = new mongoose.Schema(
	{
		question: { type: String, required: true, trim: true },
		focusArea: { type: String, default: "", trim: true },
		whatGoodLooksLike: { type: String, default: "", trim: true },
	},
	{ _id: false }
);

const questionFeedbackSchema = new mongoose.Schema(
	{
		question: { type: String, default: "" },
		assessment: { type: String, default: "" },
		tip: { type: String, default: "" },
		score: { type: Number, min: 0, max: 100, default: 0 },
	},
	{ _id: false }
);

const interviewSessionSchema = new mongoose.Schema(
	{
		user: {
			type: mongoose.Schema.Types.ObjectId,
			required: true,
			ref: "User",
			index: true,
		},
		company: {
			type: String,
			required: [true, "Please enter a company name."],
			trim: true,
			maxlength: 120,
		},
		roleTitle: {
			type: String,
			required: [true, "Please enter a role or job title."],
			trim: true,
			maxlength: 140,
		},
		jobDescription: {
			type: String,
			default: "",
			maxlength: 10000,
		},
		sourceJobId: {
			type: mongoose.Schema.Types.ObjectId,
			ref: "Job",
			default: null,
		},
		interviewType: {
			type: String,
			enum: ["behavioral", "technical", "hiring_manager", "case"],
			default: "behavioral",
		},
		difficulty: {
			type: String,
			enum: ["entry", "mid", "senior", "executive"],
			default: "mid",
		},
		resumeContext: {
			type: String,
			default: "",
			maxlength: 8000,
		},
		mode: {
			type: String,
			enum: ["voice", "text"],
			default: "voice",
		},
		status: {
			type: String,
			enum: ["ready", "in_progress", "completed", "abandoned"],
			default: "ready",
		},
		companyContext: {
			type: String,
			default: "",
		},
		plannedQuestions: {
			type: [plannedQuestionSchema],
			default: [],
		},
		transcript: {
			type: [transcriptTurnSchema],
			default: [],
		},
		durationSeconds: {
			type: Number,
			default: 0,
			min: 0,
		},
		startedAt: {
			type: Date,
			default: null,
		},
		completedAt: {
			type: Date,
			default: null,
		},
		realtimeSessionCount: {
			type: Number,
			default: 0,
			min: 0,
		},
		scorecard: {
			overallScore: { type: Number, min: 0, max: 100 },
			summary: { type: String },
			categoryScores: {
				roleFit: { type: Number, min: 0, max: 100 },
				communication: { type: Number, min: 0, max: 100 },
				specificity: { type: Number, min: 0, max: 100 },
				companyAlignment: { type: Number, min: 0, max: 100 },
			},
			strengths: { type: [String], default: [] },
			improvements: { type: [String], default: [] },
			questionFeedback: { type: [questionFeedbackSchema], default: [] },
		},
	},
	{ timestamps: true }
);

interviewSessionSchema.index({ user: 1, createdAt: -1 });

module.exports = mongoose.model("InterviewSession", interviewSessionSchema);
