const mongoose = require("mongoose");
const crypto = require("crypto");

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

const mustHaveResultSchema = new mongoose.Schema(
	{
		requirement: { type: String, default: "" },
		met: {
			type: String,
			enum: ["yes", "partial", "no", "unclear"],
			default: "unclear",
		},
		evidence: { type: String, default: "" },
	},
	{ _id: false }
);

const screeningCandidateSchema = new mongoose.Schema(
	{
		campaign: {
			type: mongoose.Schema.Types.ObjectId,
			required: true,
			ref: "ScreeningCampaign",
			index: true,
		},
		owner: {
			type: mongoose.Schema.Types.ObjectId,
			required: true,
			ref: "User",
			index: true,
		},
		candidateName: {
			type: String,
			required: [true, "Please enter your name."],
			trim: true,
			maxlength: 120,
		},
		candidateEmail: {
			type: String,
			required: [true, "Please enter your email address."],
			trim: true,
			lowercase: true,
			maxlength: 160,
		},
		resumeNotes: {
			type: String,
			default: "",
			maxlength: 8000,
		},
		consentAccepted: {
			type: Boolean,
			required: true,
			default: false,
		},
		consentAcceptedAt: {
			type: Date,
			default: Date.now,
		},
		sessionSecret: {
			type: String,
			required: true,
			default: () => crypto.randomBytes(24).toString("base64url"),
		},
		mode: {
			type: String,
			enum: ["voice", "text"],
			default: "voice",
		},
		status: {
			type: String,
			enum: ["in_progress", "completed", "abandoned"],
			default: "in_progress",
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
			default: Date.now,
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
		evaluation: {
			overallScore: { type: Number, min: 0, max: 100 },
			recommendation: {
				type: String,
				enum: ["strong_advance", "advance", "maybe", "do_not_advance"],
			},
			summary: { type: String },
			strengths: { type: [String], default: [] },
			redFlags: { type: [String], default: [] },
			mustHaveResults: { type: [mustHaveResultSchema], default: [] },
		},
	},
	{ timestamps: true }
);

screeningCandidateSchema.index({ campaign: 1, createdAt: -1 });
screeningCandidateSchema.index({ owner: 1, createdAt: -1 });

module.exports = mongoose.model("ScreeningCandidate", screeningCandidateSchema);
