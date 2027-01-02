const asyncHandler = require("express-async-handler");
const InterviewSession = require("../models/interviewSessionModel");
const Job = require("../models/jobModel");
const { generateText } = require("../config/openai");
const {
	getMaxInterviewDurationSeconds,
	getMonthlyPracticeLimit,
	getStartOfCurrentMonth,
	parseJsonFromModel,
	createRealtimeClientSecret,
	buildPracticeInterviewerPrompt,
} = require("../config/realtime");

const VALID_TYPES = new Set(["behavioral", "technical", "hiring_manager", "case"]);
const VALID_DIFFICULTIES = new Set(["entry", "mid", "senior", "executive"]);
const MAX_REALTIME_RETRIES_PER_SESSION = 3;

function clampScore(value, fallback = 0) {
	const n = Number(value);
	if (!Number.isFinite(n)) return fallback;
	return Math.max(0, Math.min(100, Math.round(n)));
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

async function generateInterviewPlan({
	company,
	roleTitle,
	jobDescription,
	interviewType,
	difficulty,
	resumeContext,
}) {
	const prompt = [
		"You are an expert hiring manager and interview coach.",
		"Create a realistic, tailored interview plan for the following target role.",
		`Company: ${company}`,
		`Role Title: ${roleTitle}`,
		`Interview Type: ${interviewType}`,
		`Seniority / Difficulty: ${difficulty}`,
		jobDescription ? `Job Description:\n${jobDescription.slice(0, 4000)}` : "",
		resumeContext ? `Candidate Resume Context:\n${resumeContext.slice(0, 2500)}` : "",
		"Return STRICT JSON only (no markdown outside JSON) with this exact schema:",
		JSON.stringify({
			companyContext: "2-3 sentences on what this company and role typically evaluate.",
			questions: [
				{
					question: "Specific interview question tailored to this company and role",
					focusArea: "Short competency label (e.g. Leadership, System Design, Role Fit)",
					whatGoodLooksLike: "1 sentence on what a strong answer includes",
				},
			],
		}),
		"Provide 6 to 8 distinct, high-signal questions likely to be asked for this specific company and role.",
	]
		.filter(Boolean)
		.join("\n\n");

	const raw = await generateText(prompt);
	const parsed = parseJsonFromModel(raw);

	const fallbackQuestions = [
		{
			question: `Walk me through your background and why the ${roleTitle} role at ${company} stands out to you.`,
			focusArea: "Motivation & Role Fit",
			whatGoodLooksLike: "Clear narrative connecting past impact to the specific role and company.",
		},
		{
			question: `Tell me about a high-stakes project relevant to ${roleTitle} where you had to navigate ambiguity or tight deadlines.`,
			focusArea: "Execution & Ownership",
			whatGoodLooksLike: "Concrete STAR story with measurable outcomes and your specific role.",
		},
		{
			question: `Describe a time you disagreed with a teammate or stakeholder. How did you handle it?`,
			focusArea: "Collaboration & Communication",
			whatGoodLooksLike: "Constructive approach, active listening, and data-backed resolution.",
		},
		{
			question: `What do you think are the biggest challenges someone stepping into ${roleTitle} at ${company} would face in the first 90 days?`,
			focusArea: "Role & Company Alignment",
			whatGoodLooksLike: "Thoughtful, realistic priorities tailored to the role.",
		},
		{
			question: "Tell me about a mistake or setback in your work and what you changed afterward.",
			focusArea: "Growth Mindset",
			whatGoodLooksLike: "Honest accountability and a concrete lesson applied later.",
		},
		{
			question: `If you joined ${company} next month, how would you measure success in your first six months?`,
			focusArea: "Impact & Metrics",
			whatGoodLooksLike: "Specific, realistic deliverables tied to team goals.",
		},
	];

	if (!parsed || !Array.isArray(parsed.questions) || parsed.questions.length === 0) {
		return {
			companyContext: `Focused ${interviewType.replace("_", " ")} interview tailored for a ${difficulty}-level ${roleTitle} candidate at ${company}.`,
			plannedQuestions: fallbackQuestions,
		};
	}

	const plannedQuestions = parsed.questions
		.filter((q) => q && typeof q.question === "string" && q.question.trim())
		.slice(0, 8)
		.map((q) => ({
			question: q.question.trim().slice(0, 500),
			focusArea: typeof q.focusArea === "string" ? q.focusArea.trim().slice(0, 120) : "Role Fit",
			whatGoodLooksLike:
				typeof q.whatGoodLooksLike === "string" ? q.whatGoodLooksLike.trim().slice(0, 400) : "",
		}));

	return {
		companyContext:
			typeof parsed.companyContext === "string" && parsed.companyContext.trim()
				? parsed.companyContext.trim().slice(0, 1000)
				: `Focused interview tailored for ${roleTitle} at ${company}.`,
		plannedQuestions: plannedQuestions.length >= 3 ? plannedQuestions : fallbackQuestions,
	};
}

async function evaluatePracticeTranscript(session, transcript) {
	const candidateTurns = transcript.filter((t) => t.speaker === "candidate");
	if (candidateTurns.length === 0) {
		return {
			overallScore: 0,
			summary:
				"No candidate responses were captured in this session. Try again with your microphone enabled or use Text Mode to get a full scorecard.",
			categoryScores: {
				roleFit: 0,
				communication: 0,
				specificity: 0,
				companyAlignment: 0,
			},
			strengths: [],
			improvements: [
				"Complete at least a few answers before ending the interview so the AI coach can evaluate your responses.",
			],
			questionFeedback: [],
		};
	}

	const formattedTranscript = transcript
		.map((t) => `${t.speaker === "interviewer" ? "Interviewer" : "Candidate"}: ${t.text}`)
		.join("\n");

	const prompt = [
		"You are an expert hiring committee coach evaluating a mock job interview transcript.",
		`Target Company: ${session.company}`,
		`Target Role: ${session.roleTitle}`,
		`Interview Type: ${session.interviewType} (${session.difficulty})`,
		session.jobDescription ? `Job Description Excerpt:\n${session.jobDescription.slice(0, 2500)}` : "",
		`Transcript:\n${formattedTranscript.slice(0, 12000)}`,
		"Evaluate honestly and constructively based ONLY on what the candidate actually said. Return STRICT JSON only with this schema:",
		JSON.stringify({
			overallScore: 78,
			summary: "2-3 sentence executive summary of interview performance.",
			categoryScores: {
				roleFit: 80,
				communication: 82,
				specificity: 72,
				companyAlignment: 76,
			},
			strengths: ["Specific strength 1", "Specific strength 2"],
			improvements: ["Actionable improvement 1", "Actionable improvement 2"],
			questionFeedback: [
				{
					question: "Question asked",
					assessment: "1-2 sentences on how the candidate answered",
					tip: "Concrete tip to make the answer stronger",
					score: 78,
				},
			],
		}),
	]
		.filter(Boolean)
		.join("\n\n");

	const raw = await generateText(prompt);
	const parsed = parseJsonFromModel(raw);

	if (!parsed || typeof parsed !== "object") {
		return {
			overallScore: 70,
			summary:
				"Your interview responses were recorded. Focus on using structured STAR examples with measurable outcomes tailored to the role.",
			categoryScores: {
				roleFit: 70,
				communication: 72,
				specificity: 68,
				companyAlignment: 70,
			},
			strengths: ["Completed the practice interview session."],
			improvements: ["Add concrete metrics and specific examples to strengthen each answer."],
			questionFeedback: [],
		};
	}

	const cats = parsed.categoryScores || {};
	return {
		overallScore: clampScore(parsed.overallScore, 70),
		summary:
			typeof parsed.summary === "string" && parsed.summary.trim()
				? parsed.summary.trim().slice(0, 1500)
				: "Practice session evaluated.",
		categoryScores: {
			roleFit: clampScore(cats.roleFit, 70),
			communication: clampScore(cats.communication, 70),
			specificity: clampScore(cats.specificity, 70),
			companyAlignment: clampScore(cats.companyAlignment, 70),
		},
		strengths: Array.isArray(parsed.strengths)
			? parsed.strengths.filter((s) => typeof s === "string" && s.trim()).slice(0, 6).map((s) => s.trim())
			: [],
		improvements: Array.isArray(parsed.improvements)
			? parsed.improvements.filter((s) => typeof s === "string" && s.trim()).slice(0, 6).map((s) => s.trim())
			: [],
		questionFeedback: Array.isArray(parsed.questionFeedback)
			? parsed.questionFeedback.slice(0, 10).map((qf) => ({
					question: typeof qf.question === "string" ? qf.question.trim().slice(0, 500) : "",
					assessment: typeof qf.assessment === "string" ? qf.assessment.trim().slice(0, 800) : "",
					tip: typeof qf.tip === "string" ? qf.tip.trim().slice(0, 500) : "",
					score: clampScore(qf.score, 70),
			  }))
			: [],
	};
}

// @desc    List user's practice interview sessions + monthly usage
// @route   GET /api/interviews/practice
// @access  Private (Individual+)
const listPracticeSessions = asyncHandler(async (req, res) => {
	const monthStart = getStartOfCurrentMonth();
	const monthlyLimit = getMonthlyPracticeLimit(req.subscriptionTier);

	const [sessions, usedThisMonth] = await Promise.all([
		InterviewSession.find({ user: req.user._id })
			.select(
				"company roleTitle interviewType difficulty mode status durationSeconds createdAt completedAt scorecard.overallScore scorecard.summary"
			)
			.sort({ createdAt: -1 })
			.limit(50),
		InterviewSession.countDocuments({
			user: req.user._id,
			createdAt: { $gte: monthStart },
		}),
	]);

	res.status(200).json({
		sessions,
		usage: {
			usedThisMonth,
			monthlyLimit,
			tier: req.subscriptionTier,
			maxDurationSeconds: getMaxInterviewDurationSeconds(),
		},
	});
});

// @desc    Create a tailored practice interview session
// @route   POST /api/interviews/practice
// @access  Private (Individual+)
const createPracticeSession = asyncHandler(async (req, res) => {
	let {
		company = "",
		roleTitle = "",
		jobDescription = "",
		sourceJobId = null,
		interviewType = "behavioral",
		difficulty = "mid",
		resumeContext = "",
		mode = "voice",
	} = req.body || {};

	// Optionally prefill from a saved cover-letter Job owned by this user
	if (sourceJobId) {
		const savedJob = await Job.findOne({ _id: sourceJobId, user: req.user._id });
		if (savedJob) {
			if (!company) company = savedJob.company || "";
			if (!roleTitle) roleTitle = savedJob.jobTitle || "";
			if (!jobDescription) jobDescription = savedJob.jobDescription || "";
			if (!resumeContext && savedJob.resume) resumeContext = savedJob.resume;
		}
	}

	company = String(company || "").trim().slice(0, 120);
	roleTitle = String(roleTitle || "").trim().slice(0, 140);
	jobDescription = String(jobDescription || "").trim().slice(0, 10000);
	resumeContext = String(resumeContext || "").trim().slice(0, 8000);
	interviewType = VALID_TYPES.has(interviewType) ? interviewType : "behavioral";
	difficulty = VALID_DIFFICULTIES.has(difficulty) ? difficulty : "mid";
	mode = mode === "text" ? "text" : "voice";

	if (!company || !roleTitle) {
		return res.status(400).json({
			message: "Please provide both a company name and role title.",
		});
	}

	// Enforce monthly practice cap per plan
	const monthStart = getStartOfCurrentMonth();
	const monthlyLimit = getMonthlyPracticeLimit(req.subscriptionTier);
	const usedThisMonth = await InterviewSession.countDocuments({
		user: req.user._id,
		createdAt: { $gte: monthStart },
	});

	if (usedThisMonth >= monthlyLimit) {
		return res.status(429).json({
			message: `You have reached your monthly limit of ${monthlyLimit} AI practice interviews on your current plan.`,
			usedThisMonth,
			monthlyLimit,
		});
	}

	const plan = await generateInterviewPlan({
		company,
		roleTitle,
		jobDescription,
		interviewType,
		difficulty,
		resumeContext,
	});

	const session = await InterviewSession.create({
		user: req.user._id,
		company,
		roleTitle,
		jobDescription,
		sourceJobId: sourceJobId || null,
		interviewType,
		difficulty,
		resumeContext,
		mode,
		status: "ready",
		companyContext: plan.companyContext,
		plannedQuestions: plan.plannedQuestions,
	});

	res.status(201).json({
		session,
		maxDurationSeconds: getMaxInterviewDurationSeconds(),
	});
});

// @desc    Get single practice session details
// @route   GET /api/interviews/practice/:id
// @access  Private (Individual+)
const getPracticeSession = asyncHandler(async (req, res) => {
	const session = await InterviewSession.findOne({
		_id: req.params.id,
		user: req.user._id,
	});
	if (!session) {
		return res.status(404).json({ message: "Practice interview session not found." });
	}
	res.status(200).json({
		session,
		maxDurationSeconds: getMaxInterviewDurationSeconds(),
	});
});

// @desc    Delete a practice session
// @route   DELETE /api/interviews/practice/:id
// @access  Private (Individual+)
const deletePracticeSession = asyncHandler(async (req, res) => {
	const session = await InterviewSession.findOneAndDelete({
		_id: req.params.id,
		user: req.user._id,
	});
	if (!session) {
		return res.status(404).json({ message: "Practice interview session not found." });
	}
	res.status(200).json({ deleted: true, id: req.params.id });
});

// @desc    Mint short-lived OpenAI Realtime ephemeral secret for WebRTC voice
// @route   POST /api/interviews/practice/:id/realtime-session
// @access  Private (Individual+)
const createPracticeRealtimeSession = asyncHandler(async (req, res) => {
	const session = await InterviewSession.findOne({
		_id: req.params.id,
		user: req.user._id,
	});
	if (!session) {
		return res.status(404).json({ message: "Practice interview session not found." });
	}
	if (session.status === "completed") {
		return res.status(400).json({ message: "This interview session is already completed." });
	}
	if ((session.realtimeSessionCount || 0) >= MAX_REALTIME_RETRIES_PER_SESSION) {
		return res.status(429).json({
			message:
				"Maximum live voice reconnect attempts reached for this session. You can continue in Text Mode or start a new session.",
		});
	}

	const instructions = buildPracticeInterviewerPrompt(session);
	const realtime = await createRealtimeClientSecret({
		instructions,
		maxDurationSeconds: getMaxInterviewDurationSeconds(),
		safetyIdentifier: `practice:${req.user._id}`,
	});

	session.status = "in_progress";
	session.mode = "voice";
	if (!session.startedAt) session.startedAt = new Date();
	session.realtimeSessionCount = (session.realtimeSessionCount || 0) + 1;
	await session.save();

	res.status(200).json(realtime);
});

// @desc    Graceful text fallback turn when mic/WebRTC is unavailable
// @route   POST /api/interviews/practice/:id/text-turn
// @access  Private (Individual+)
const practiceTextTurn = asyncHandler(async (req, res) => {
	const session = await InterviewSession.findOne({
		_id: req.params.id,
		user: req.user._id,
	});
	if (!session) {
		return res.status(404).json({ message: "Practice interview session not found." });
	}
	if (session.status === "completed") {
		return res.status(400).json({ message: "This interview session is already completed." });
	}

	const message = typeof req.body?.message === "string" ? req.body.message.trim().slice(0, 3000) : "";
	const isStart = Boolean(req.body?.start);

	if (!isStart && !message) {
		return res.status(400).json({ message: "Please enter a response." });
	}

	if (message) {
		session.transcript.push({
			speaker: "candidate",
			text: message,
			timestamp: new Date(),
		});
	}

	const systemInstructions = buildPracticeInterviewerPrompt(session);
	const historyText = session.transcript
		.slice(-20)
		.map((t) => `${t.speaker === "interviewer" ? "Interviewer" : "Candidate"}: ${t.text}`)
		.join("\n");

	const prompt = [
		systemInstructions,
		historyText
			? `Conversation so far:\n${historyText}\n\nRespond as the Interviewer with your next concise turn (2-3 sentences max, one question at a time):`
			: "Begin the interview now with a brief warm greeting and Question 1:",
	].join("\n\n");

	const reply = (await generateText(prompt)).trim();

	session.transcript.push({
		speaker: "interviewer",
		text: reply,
		timestamp: new Date(),
	});
	session.status = "in_progress";
	session.mode = "text";
	if (!session.startedAt) session.startedAt = new Date();
	await session.save();

	res.status(200).json({
		reply,
		transcript: session.transcript,
	});
});

// @desc    Complete practice session, save transcript & generate scorecard
// @route   POST /api/interviews/practice/:id/complete
// @access  Private (Individual+)
const completePracticeSession = asyncHandler(async (req, res) => {
	const session = await InterviewSession.findOne({
		_id: req.params.id,
		user: req.user._id,
	});
	if (!session) {
		return res.status(404).json({ message: "Practice interview session not found." });
	}
	if (session.status === "completed" && session.scorecard && session.scorecard.summary) {
		return res.status(200).json({ session });
	}

	const incomingTranscript = sanitizeTranscript(req.body?.transcript);
	const finalTranscript =
		incomingTranscript.length > 0 ? incomingTranscript : session.transcript || [];

	const maxDur = getMaxInterviewDurationSeconds();
	const rawDuration = Number(req.body?.durationSeconds);
	const durationSeconds = Number.isFinite(rawDuration)
		? Math.max(0, Math.min(maxDur + 60, Math.round(rawDuration)))
		: session.durationSeconds || 0;

	const scorecard = await evaluatePracticeTranscript(session, finalTranscript);

	session.transcript = finalTranscript;
	session.durationSeconds = durationSeconds;
	session.mode = req.body?.mode === "text" ? "text" : session.mode || "voice";
	session.status = "completed";
	session.completedAt = new Date();
	session.scorecard = scorecard;
	await session.save();

	res.status(200).json({ session });
});

module.exports = {
	listPracticeSessions,
	createPracticeSession,
	getPracticeSession,
	deletePracticeSession,
	createPracticeRealtimeSession,
	practiceTextTurn,
	completePracticeSession,
};
