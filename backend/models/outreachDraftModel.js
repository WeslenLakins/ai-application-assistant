const mongoose = require("mongoose");

// Saved AI outreach email drafts. The site never sends these emails;
// users copy them or open them in their own email app.
const outreachDraftSchema = mongoose.Schema(
	{
		user: {
			type: mongoose.Schema.Types.ObjectId,
			required: true,
			ref: "User",
		},
		purpose: {
			type: String,
			required: true,
			enum: ["networking", "referral", "followup", "hiringManager", "checkin"],
		},
		contactEmail: { type: String, default: "" },
		contactName: { type: String, default: "" },
		contactPosition: { type: String, default: "" },
		company: { type: String, default: "" },
		domain: { type: String, default: "" },
		note: { type: String, default: "" },
		contextType: { type: String, default: "" },
		subject: { type: String, required: true },
		body: { type: String, required: true },
	},
	{ timestamps: true }
);

outreachDraftSchema.index({ user: 1, createdAt: -1 });

module.exports = mongoose.model("OutreachDraft", outreachDraftSchema);
