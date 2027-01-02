const mongoose = require("mongoose");
const crypto = require("crypto");

const screeningCampaignSchema = new mongoose.Schema(
	{
		user: {
			type: mongoose.Schema.Types.ObjectId,
			required: true,
			ref: "User",
			index: true,
		},
		companyName: {
			type: String,
			required: [true, "Please enter your company name."],
			trim: true,
			maxlength: 120,
		},
		roleTitle: {
			type: String,
			required: [true, "Please enter the role title."],
			trim: true,
			maxlength: 140,
		},
		jobDescription: {
			type: String,
			required: [true, "Please enter a job description."],
			maxlength: 10000,
		},
		mustHaveQualifications: {
			type: [String],
			default: [],
		},
		questions: {
			type: [String],
			default: [],
		},
		maxCandidates: {
			type: Number,
			default: 15,
			min: 1,
			max: 100,
		},
		passScoreThreshold: {
			type: Number,
			default: 70,
			min: 0,
			max: 100,
		},
		maxDurationSeconds: {
			type: Number,
			default: 600,
			min: 180,
			max: 900,
		},
		status: {
			type: String,
			enum: ["active", "paused", "closed"],
			default: "active",
		},
		inviteToken: {
			type: String,
			required: true,
			unique: true,
			index: true,
			default: () => crypto.randomBytes(18).toString("base64url"),
		},
		completedCount: {
			type: Number,
			default: 0,
			min: 0,
		},
	},
	{ timestamps: true }
);

screeningCampaignSchema.index({ user: 1, createdAt: -1 });

module.exports = mongoose.model("ScreeningCampaign", screeningCampaignSchema);
