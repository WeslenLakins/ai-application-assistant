const crypto = require("crypto");
const asyncHandler = require("express-async-handler");
const ScreeningCampaign = require("../models/screeningCampaignModel");
const ScreeningCandidate = require("../models/screeningCandidateModel");
const { generateText } = require("../config/openai");
const {
	getMaxInterviewDurationSeconds,
	getMonthlyScreeningLimit,
	getStartOfCurrentMonth,
	parseJsonFromModel,
	createRealtimeClientSecret,
	buildScreeningInterviewerPrompt,
} = require("../config/realtime");

const MAX_REALTIME_RETRIES_PER_CANDIDATE = 3;
const VALID_CAMPAIGN_STATUSES = new Set(["active", "paused", "closed"]);
const VALID_RECOMMENDATIONS = new Set([
	"strong_advance",
	"advance",
	"maybe",
	"do_not_advance",
]);
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function clampScore(value, fallback = 0) {
	const n = Number(value);
	if (!Number.isFinite(n)) return fallback;
	return Math.max(0, Math.min(100, Math.round(n)));
}

function timingSafeSecretMatch(provided, expected) {
	if (typeof provided !== "string" || typeof expected !== "string") return false;
	const a = Buffer.from(provided);
	const b = Buffer.from(expected);
	if (a.length !== b.length) return false;
	return crypto.timingSafeEqual(a, b);
}

function sanitizeStringList(input, maxItems = 10, maxLen = 300) {
	if (Array.isArray(input)) {
		return input
			.filter((s) => typeof s === "string" && s.trim().length > 0)
			.slice(0, maxItems)
			.map((s) => s.trim().slice(0, maxLen));
	}
	if (typeof input === "string") {
		return input
			.split(/\r?\n/)
			.map((s) => s.replace(/^[-*•\d.)\s]+/, "").trim())
			.filter(Boolean)
			.slice(0, maxItems)
			.map((s) => s.slice(0, maxLen));
	}
	return [];
}

function sanitizeTranscript(turns) {
	if (!Array.isArray(turns)) return [];
	return turns
		.filter(
			(t) =>
				t &&
				(t.speaker === "interviewer" || t.speaker === "candidate") &&
				typeof t.text === "string" &&
				t.text.trim().length > 0
		)
		.slice(0, 200)
		.map((t) => ({
			speaker: t.speaker,
			text: t.text.trim().slice(0, 4000),
			timestamp: t.timestamp ? new Date(t.timestamp) : new Date(),
		}));
}

async function generateScreeningQuestions({
	companyName,
	roleTitle,
	jobDescription,
	mustHaveQualifications = [],
}) {
	const prompt = [
		"You are an experienced technical and executive recruiter designing a structured first-round voice screening interview.",
		`Company: ${companyName}`,
		`Role Title: ${roleTitle}`,
		`Job Description:\n${String(jobDescription || "").slice(0, 4000)}`,
		mustHaveQualifications.length
			? `Must-Have Qualifications:\n- ${mustHaveQualifications.join("\n- ")}`
			: "",
		"Return STRICT JSON only: { \"questions\": [\"...\"] } with 4 to 5 concise, fair, job-relevant first-round screening questions that can be answered naturally in a 10-minute voice screen.",
	]
		.filter(Boolean)
		.join("\n\n");

	const raw = await generateText(prompt);
	const parsed = parseJsonFromModel(raw);
	const questions = parsed && Array.isArray(parsed.questions)
		? sanitizeStringList(parsed.questions, 6, 400)
		: [];

	if (questions.length >= 3) {
		return questions;
	}
	return [
		`Tell us briefly about your most relevant experience for the ${roleTitle} role.`,
		`What interests you most about joining ${companyName} in this position?`,
		"Walk us through a recent project or accomplishment that best demonstrates your core skills for this role.",
		"What are your target timeline, work arrangement preferences, and any key requirements for your next role?",
	];
}

async function evaluateScreeningTranscript(campaign, candidate, transcript) {
	const candidateTurns = transcript.filter((t) => t.speaker === "candidate");
	if (candidateTurns.length === 0) {
		return {
			overallScore: 0,
			recommendation: "do_not_advance",
			summary: "No candidate responses were recorded during this screening session.",
			strengths: [],
			redFlags: ["Session ended without candidate responses."],
			mustHaveResults: (campaign.mustHaveQualifications || []).map((req) => ({
				requirement: req,
				met: "unclear",
				evidence: "No responses captured.",
			})),
		};
	}

	const formattedTranscript = transcript
		.map((t) => `${t.speaker === "interviewer" ? "AI Screener" : "Candidate"}: ${t.text}`)
		.join("\n");

	const prompt = [
		"You are an objective hiring committee analyst evaluating a first-round AI screening interview.",
		`Company: ${campaign.companyName}`,
		`Role: ${campaign.roleTitle}`,
		`Pass Score Threshold: ${campaign.passScoreThreshold || 70}/100`,
		`Job Description:\n${String(campaign.jobDescription || "").slice(0, 3000)}`,
		(campaign.mustHaveQualifications || []).length
			? `Must-Have Qualifications:\n- ${campaign.mustHaveQualifications.join("\n- ")}`
			: "",
		candidate.resumeNotes
			? `Candidate Background Notes:\n${candidate.resumeNotes.slice(0, 1500)}`
			: "",
		`Transcript:\n${formattedTranscript.slice(0, 12000)}`,
		"Evaluate strictly on job-relevant qualifications and evidence in the transcript. Return STRICT JSON only with this exact schema:",
		JSON.stringify({
			overallScore: 82,
			recommendation: "advance",
			summary: "2-3 sentence hiring manager summary.",
			strengths: ["Evidence-backed strength 1", "Strength 2"],
			redFlags: ["Any gaps or concerns, or empty array if none"],
			mustHaveResults: [
				{
					requirement: "Exact must-have requirement text",
					met: "yes",
					evidence: "Brief quote or observation from transcript",
				},
			],
		}),
		'recommendation must be one of: "strong_advance", "advance", "maybe", "do_not_advance".',
		'mustHaveResults[].met must be one of: "yes", "partial", "no", "unclear".',
	]
		.filter(Boolean)
		.join("\n\n");

	const raw = await generateText(prompt);
	const parsed = parseJsonFromModel(raw);

	if (!parsed || typeof parsed !== "object") {
		return {
			overallScore: 65,
			recommendation: "maybe",
			summary: "Candidate completed the screening interview. Manual transcript review recommended.",
			strengths: ["Completed all screening prompts."],
			redFlags: [],
			mustHaveResults: (campaign.mustHaveQualifications || []).map((req) => ({
				requirement: req,
				met: "unclear",
				evidence: "Review transcript for details.",
			})),
		};
	}

	const overallScore = clampScore(parsed.overallScore, 65);
	const threshold = campaign.passScoreThreshold || 70;
	let recommendation = VALID_RECOMMENDATIONS.has(parsed.recommendation)
		? parsed.recommendation
		: overallScore >= Math.max(85, threshold + 10)
		? "strong_advance"
		: overallScore >= threshold
		? "advance"
		: overallScore >= Math.max(50, threshold - 15)
		? "maybe"
		: "do_not_advance";

	const validMet = new Set(["yes", "partial", "no", "unclear"]);
	const mustHaveResults = Array.isArray(parsed.mustHaveResults)
		? parsed.mustHaveResults.slice(0, 10).map((item) => ({
				requirement:
					typeof item.requirement === "string" ? item.requirement.trim().slice(0, 300) : "",
				met: validMet.has(item.met) ? item.met : "unclear",
				evidence: typeof item.evidence === "string" ? item.evidence.trim().slice(0, 500) : "",
		  }))
		: [];

	return {
		overallScore,
		recommendation,
		summary:
			typeof parsed.summary === "string" && parsed.summary.trim()
				? parsed.summary.trim().slice(0, 1500)
				: "Screening interview evaluated.",
		strengths: sanitizeStringList(parsed.strengths, 6, 300),
		redFlags: sanitizeStringList(parsed.redFlags, 6, 300),
		mustHaveResults,
	};
}

// ============================
// ENTERPRISE OWNER ENDPOINTS
// ============================

// @desc    List Enterprise owner's screening campaigns + monthly screening usage
// @route   GET /api/screening/campaigns
// @access  Private (Enterprise)
const listCampaigns = asyncHandler(async (req, res) => {
	const monthStart = getStartOfCurrentMonth();
	const monthlyLimit = getMonthlyScreeningLimit(req.subscriptionTier);

	const [campaigns, usedThisMonth] = await Promise.all([
		ScreeningCampaign.find({ user: req.user._id }).sort({ createdAt: -1 }).limit(50),
		ScreeningCandidate.countDocuments({
			owner: req.user._id,
			createdAt: { $gte: monthStart },
		}),
	]);

	res.status(200).json({
		campaigns,
		usage: {
			usedThisMonth,
			monthlyLimit,
			tier: req.subscriptionTier,
		},
	});
});

// @desc    Generate AI-suggested screening questions before creating a campaign
// @route   POST /api/screening/campaigns/suggest-questions
// @access  Private (Enterprise)
const suggestScreeningQuestions = asyncHandler(async (req, res) => {
	const companyName = String(req.body?.companyName || "").trim().slice(0, 120);
	const roleTitle = String(req.body?.roleTitle || "").trim().slice(0, 140);
	const jobDescription = String(req.body?.jobDescription || "").trim().slice(0, 10000);
	const mustHaveQualifications = sanitizeStringList(req.body?.mustHaveQualifications, 10, 240);

	if (!companyName || !roleTitle || !jobDescription) {
		return res.status(400).json({
			message: "Please enter company name, role title, and job description first.",
		});
	}

	const questions = await generateScreeningQuestions({
		companyName,
		roleTitle,
		jobDescription,
		mustHaveQualifications,
	});

	res.status(200).json({ questions });
});

// @desc    Create a new Business AI Screening campaign
// @route   POST /api/screening/campaigns
// @access  Private (Enterprise)
const createCampaign = asyncHandler(async (req, res) => {
	const companyName = String(req.body?.companyName || "").trim().slice(0, 120);
	const roleTitle = String(req.body?.roleTitle || "").trim().slice(0, 140);
	const jobDescription = String(req.body?.jobDescription || "").trim().slice(0, 10000);
	const mustHaveQualifications = sanitizeStringList(req.body?.mustHaveQualifications, 10, 240);
	let questions = sanitizeStringList(req.body?.questions, 6, 400);

	if (!companyName || !roleTitle || !jobDescription) {
		return res.status(400).json({
			message: "Company name, role title, and job description are required.",
		});
	}

	if (questions.length === 0) {
		questions = await generateScreeningQuestions({
			companyName,
			roleTitle,
			jobDescription,
			mustHaveQualifications,
		});
	}

	const rawMaxCandidates = Number(req.body?.maxCandidates);
	const maxCandidates = Number.isFinite(rawMaxCandidates)
		? Math.max(1, Math.min(100, Math.round(rawMaxCandidates)))
		: 15;

	const rawPassThreshold = Number(req.body?.passScoreThreshold);
	const passScoreThreshold = Number.isFinite(rawPassThreshold)
		? Math.max(0, Math.min(100, Math.round(rawPassThreshold)))
		: 70;

	const globalMaxDuration = getMaxInterviewDurationSeconds();
	const rawDuration = Number(req.body?.maxDurationSeconds);
	const maxDurationSeconds = Number.isFinite(rawDuration)
		? Math.max(180, Math.min(globalMaxDuration, Math.round(rawDuration)))
		: Math.min(600, globalMaxDuration);

	const campaign = await ScreeningCampaign.create({
		user: req.user._id,
		companyName,
		roleTitle,
		jobDescription,
		mustHaveQualifications,
		questions,
		maxCandidates,
		passScoreThreshold,
		maxDurationSeconds,
		status: "active",
	});

	res.status(201).json({ campaign });
});

// @desc    Get campaign details + all candidate results (owner only)
// @route   GET /api/screening/campaigns/:campaignId
// @access  Private (Enterprise)
const getCampaignDetail = asyncHandler(async (req, res) => {
	const campaign = await ScreeningCampaign.findOne({
		_id: req.params.campaignId,
		user: req.user._id,
	});
	if (!campaign) {
		return res.status(404).json({ message: "Screening campaign not found." });
	}

	const candidates = await ScreeningCandidate.find({ campaign: campaign._id })
		.select("-sessionSecret")
		.sort({ "evaluation.overallScore": -1, createdAt: -1 });

	res.status(200).json({ campaign, candidates });
});

// @desc    Update campaign status (active/paused/closed) or settings
// @route   PATCH /api/screening/campaigns/:campaignId
// @access  Private (Enterprise)
const updateCampaign = asyncHandler(async (req, res) => {
	const campaign = await ScreeningCampaign.findOne({
		_id: req.params.campaignId,
		user: req.user._id,
	});
	if (!campaign) {
		return res.status(404).json({ message: "Screening campaign not found." });
	}

	if (req.body?.status !== undefined) {
		if (!VALID_CAMPAIGN_STATUSES.has(req.body.status)) {
			return res.status(400).json({ message: "Invalid campaign status." });
		}
		campaign.status = req.body.status;
	}
	if (req.body?.maxCandidates !== undefined) {
		const n = Number(req.body.maxCandidates);
		if (Number.isFinite(n)) {
			campaign.maxCandidates = Math.max(1, Math.min(100, Math.round(n)));
		}
	}
	if (req.body?.passScoreThreshold !== undefined) {
		const n = Number(req.body.passScoreThreshold);
		if (Number.isFinite(n)) {
			campaign.passScoreThreshold = Math.max(0, Math.min(100, Math.round(n)));
		}
	}
	if (req.body?.questions !== undefined) {
		const q = sanitizeStringList(req.body.questions, 6, 400);
		if (q.length > 0) campaign.questions = q;
	}
	if (req.body?.mustHaveQualifications !== undefined) {
		campaign.mustHaveQualifications = sanitizeStringList(
			req.body.mustHaveQualifications,
			10,
			240
		);
	}

	await campaign.save();
	res.status(200).json({ campaign });
});

// @desc    Delete screening campaign and its candidate attempts
// @route   DELETE /api/screening/campaigns/:campaignId
// @access  Private (Enterprise)
const deleteCampaign = asyncHandler(async (req, res) => {
	const campaign = await ScreeningCampaign.findOneAndDelete({
		_id: req.params.campaignId,
		user: req.user._id,
	});
	if (!campaign) {
		return res.status(404).json({ message: "Screening campaign not found." });
	}
	await ScreeningCandidate.deleteMany({ campaign: campaign._id });
	res.status(200).json({ deleted: true, id: req.params.campaignId });
});

// ============================
// PUBLIC CANDIDATE ENDPOINTS
// ============================

// @desc    Get public metadata for a candidate screening invite link
// @route   GET /api/screening/public/:token
// @access  Public (token-gated)
const getPublicCampaign = asyncHandler(async (req, res) => {
	const token = String(req.params.token || "").trim();
	const campaign = await ScreeningCampaign.findOne({ inviteToken: token }).select(
		"companyName roleTitle jobDescription status maxCandidates completedCount maxDurationSeconds questions"
	);

	if (!campaign) {
		return res.status(404).json({
			message: "This interview link is invalid or no longer exists.",
		});
	}

	const isFull = (campaign.completedCount || 0) >= campaign.maxCandidates;
	const accepting = campaign.status === "active" && !isFull;

	let unavailableReason = null;
	if (campaign.status === "paused") {
		unavailableReason = "This screening interview is currently paused by the hiring team.";
	} else if (campaign.status === "closed") {
		unavailableReason = "This screening interview has been closed by the hiring team.";
	} else if (isFull) {
		unavailableReason = "This screening interview has reached its maximum number of candidates.";
	}

	res.status(200).json({
		companyName: campaign.companyName,
		roleTitle: campaign.roleTitle,
		descriptionPreview: String(campaign.jobDescription || "").slice(0, 600),
		questionCount: (campaign.questions || []).length,
		maxDurationSeconds: campaign.maxDurationSeconds || 600,
		status: campaign.status,
		accepting,
		unavailableReason,
	});
});

// @desc    Start a candidate screening session via invite link
// @route   POST /api/screening/public/:token/start
// @access  Public (token-gated, IP rate-limited)
const startPublicScreening = asyncHandler(async (req, res) => {
	const token = String(req.params.token || "").trim();
	const campaign = await ScreeningCampaign.findOne({ inviteToken: token });

	if (!campaign) {
		return res.status(404).json({
			message: "This interview link is invalid or no longer exists.",
		});
	}
	if (campaign.status !== "active") {
		return res.status(403).json({
			message:
				campaign.status === "paused"
					? "This screening interview is currently paused."
					: "This screening interview is closed and no longer accepting candidates.",
		});
	}
	if ((campaign.completedCount || 0) >= campaign.maxCandidates) {
		return res.status(403).json({
			message: "This screening interview has reached its candidate limit.",
		});
	}

	const candidateName = String(req.body?.candidateName || "").trim().slice(0, 120);
	const candidateEmail = String(req.body?.candidateEmail || "").trim().toLowerCase().slice(0, 160);
	const resumeNotes = String(req.body?.resumeNotes || "").trim().slice(0, 8000);
	const consentAccepted = req.body?.consentAccepted === true;
	const mode = req.body?.mode === "text" ? "text" : "voice";

	if (!candidateName) {
		return res.status(400).json({ message: "Please enter your full name." });
	}
	if (!candidateEmail || !EMAIL_REGEX.test(candidateEmail)) {
		return res.status(400).json({ message: "Please enter a valid email address." });
	}
	if (!consentAccepted) {
		return res.status(400).json({
			message: "Please confirm your consent to participate in the AI screening interview.",
		});
	}

	// Enforce owner's monthly Enterprise screening cap
	const monthStart = getStartOfCurrentMonth();
	const monthlyLimit = getMonthlyScreeningLimit("enterprise");
	const ownerMonthlyCount = await ScreeningCandidate.countDocuments({
		owner: campaign.user,
		createdAt: { $gte: monthStart },
	});
	if (ownerMonthlyCount >= monthlyLimit) {
		return res.status(429).json({
			message:
				"This hiring campaign has temporarily reached its monthly interview capacity. Please contact the employer.",
		});
	}

	const candidate = await ScreeningCandidate.create({
		campaign: campaign._id,
		owner: campaign.user,
		candidateName,
		candidateEmail,
		resumeNotes,
		consentAccepted: true,
		consentAcceptedAt: new Date(),
		mode,
		status: "in_progress",
		startedAt: new Date(),
	});

	res.status(201).json({
		sessionId: candidate._id,
		sessionSecret: candidate.sessionSecret,
		companyName: campaign.companyName,
		roleTitle: campaign.roleTitle,
		questionCount: (campaign.questions || []).length,
		maxDurationSeconds: campaign.maxDurationSeconds || 600,
	});
});

// Helper to verify candidate token + sessionId + x-screening-secret
async function loadAuthorizedCandidateSession(req, res) {
	const token = String(req.params.token || "").trim();
	const secret = req.headers["x-screening-secret"] || req.body?.sessionSecret;

	const campaign = await ScreeningCampaign.findOne({ inviteToken: token });
	if (!campaign) {
		res.status(404).json({ message: "Screening campaign not found." });
		return null;
	}

	const candidate = await ScreeningCandidate.findOne({
		_id: req.params.sessionId,
		campaign: campaign._id,
	});
	if (!candidate) {
		res.status(404).json({ message: "Screening session not found." });
		return null;
	}

	if (!timingSafeSecretMatch(String(secret || ""), candidate.sessionSecret)) {
		res.status(401).json({ message: "Invalid screening session credentials." });
		return null;
	}

	return { campaign, candidate };
}

// @desc    Mint OpenAI Realtime ephemeral secret for candidate screening voice room
// @route   POST /api/screening/public/:token/sessions/:sessionId/realtime-session
// @access  Public (session-secret gated, IP rate-limited)
const createPublicRealtimeSession = asyncHandler(async (req, res) => {
	const ctx = await loadAuthorizedCandidateSession(req, res);
	if (!ctx) return;
	const { campaign, candidate } = ctx;

	if (campaign.status !== "active") {
		return res.status(403).json({ message: "This screening campaign is no longer active." });
	}
	if (candidate.status === "completed") {
		return res.status(400).json({ message: "This screening interview has already been submitted." });
	}
	if ((candidate.realtimeSessionCount || 0) >= MAX_REALTIME_RETRIES_PER_CANDIDATE) {
		return res.status(429).json({
			message:
				"Maximum live voice reconnect attempts reached. Please continue in Text Mode to complete your interview.",
		});
	}

	const instructions = buildScreeningInterviewerPrompt(campaign, candidate);
	const realtime = await createRealtimeClientSecret({
		instructions,
		maxDurationSeconds: campaign.maxDurationSeconds || 600,
		safetyIdentifier: `screening:${campaign._id}`,
	});

	candidate.mode = "voice";
	candidate.realtimeSessionCount = (candidate.realtimeSessionCount || 0) + 1;
	await candidate.save();

	res.status(200).json(realtime);
});

// @desc    Text fallback turn for candidate screening
// @route   POST /api/screening/public/:token/sessions/:sessionId/text-turn
// @access  Public (session-secret gated, IP rate-limited)
const publicScreeningTextTurn = asyncHandler(async (req, res) => {
	const ctx = await loadAuthorizedCandidateSession(req, res);
	if (!ctx) return;
	const { campaign, candidate } = ctx;

	if (campaign.status !== "active") {
		return res.status(403).json({ message: "This screening campaign is no longer active." });
	}
	if (candidate.status === "completed") {
		return res.status(400).json({ message: "This screening interview has already been submitted." });
	}

	const message = typeof req.body?.message === "string" ? req.body.message.trim().slice(0, 3000) : "";
	const isStart = Boolean(req.body?.start);
	if (!isStart && !message) {
		return res.status(400).json({ message: "Please enter a response." });
	}

	if (message) {
		candidate.transcript.push({
			speaker: "candidate",
			text: message,
			timestamp: new Date(),
		});
	}

	const systemInstructions = buildScreeningInterviewerPrompt(campaign, candidate);
	const historyText = candidate.transcript
		.slice(-20)
		.map((t) => `${t.speaker === "interviewer" ? "AI Screener" : "Candidate"}: ${t.text}`)
		.join("\n");

	const prompt = [
		systemInstructions,
		historyText
			? `Conversation so far:\n${historyText}\n\nRespond as the AI Screener with your next concise turn (2-3 sentences max, one question at a time):`
			: "Begin the screening interview now with a brief friendly greeting and Question 1:",
	].join("\n\n");

	const reply = (await generateText(prompt)).trim();

	candidate.transcript.push({
		speaker: "interviewer",
		text: reply,
		timestamp: new Date(),
	});
	candidate.mode = "text";
	await candidate.save();

	res.status(200).json({
		reply,
		transcript: candidate.transcript,
	});
});

// @desc    Complete candidate screening interview & evaluate privately for hiring team
// @route   POST /api/screening/public/:token/sessions/:sessionId/complete
// @access  Public (session-secret gated, IP rate-limited)
const completePublicScreening = asyncHandler(async (req, res) => {
	const ctx = await loadAuthorizedCandidateSession(req, res);
	if (!ctx) return;
	const { campaign, candidate } = ctx;

	if (candidate.status === "completed") {
		return res.status(200).json({
			status: "completed",
			companyName: campaign.companyName,
			roleTitle: campaign.roleTitle,
			completedAt: candidate.completedAt,
			message: `Thank you, ${candidate.candidateName}! Your screening interview has been submitted to ${campaign.companyName}.`,
		});
	}

	const incomingTranscript = sanitizeTranscript(req.body?.transcript);
	const finalTranscript =
		incomingTranscript.length > 0 ? incomingTranscript : candidate.transcript || [];

	const maxDur = campaign.maxDurationSeconds || 600;
	const rawDuration = Number(req.body?.durationSeconds);
	const durationSeconds = Number.isFinite(rawDuration)
		? Math.max(0, Math.min(maxDur + 60, Math.round(rawDuration)))
		: candidate.durationSeconds || 0;

	const evaluation = await evaluateScreeningTranscript(campaign, candidate, finalTranscript);

	candidate.transcript = finalTranscript;
	candidate.durationSeconds = durationSeconds;
	candidate.mode = req.body?.mode === "text" ? "text" : candidate.mode || "voice";
	candidate.status = "completed";
	candidate.completedAt = new Date();
	candidate.evaluation = evaluation;
	await candidate.save();

	await ScreeningCampaign.updateOne(
		{ _id: campaign._id },
		{ $inc: { completedCount: 1 } }
	);

	// IMPORTANT: Never expose private hiring score or evaluation to the candidate!
	res.status(200).json({
		status: "completed",
		companyName: campaign.companyName,
		roleTitle: campaign.roleTitle,
		completedAt: candidate.completedAt,
		message: `Thank you, ${candidate.candidateName}! Your first-round screening interview has been submitted to the ${campaign.companyName} hiring team.`,
	});
});

module.exports = {
	listCampaigns,
	suggestScreeningQuestions,
	createCampaign,
	getCampaignDetail,
	updateCampaign,
	deleteCampaign,
	getPublicCampaign,
	startPublicScreening,
	createPublicRealtimeSession,
	publicScreeningTextTurn,
	completePublicScreening,
};
