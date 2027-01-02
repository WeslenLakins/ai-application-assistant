const { GenerationError, logError } = require("./openai");

const OPENAI_REALTIME_CLIENT_SECRETS_URL =
	"https://api.openai.com/v1/realtime/client_secrets";
const OPENAI_REALTIME_WEBRTC_CALLS_URL =
	"https://api.openai.com/v1/realtime/calls";

const getRealtimeModel = () =>
	process.env.OPENAI_REALTIME_MODEL || "gpt-realtime-2.1-mini";

const getRealtimeVoice = () =>
	process.env.OPENAI_REALTIME_VOICE || "alloy";

const getMaxInterviewDurationSeconds = () => {
	const raw = Number(process.env.INTERVIEW_MAX_DURATION_SECONDS);
	if (Number.isFinite(raw) && raw >= 180 && raw <= 1800) {
		return Math.floor(raw);
	}
	return 720; // 12 minutes default
};

const getMonthlyPracticeLimit = (tier) => {
	if (tier === "admin") return 9999;
	if (tier === "enterprise") {
		const raw = Number(process.env.INTERVIEW_PRACTICE_MONTHLY_LIMIT_ENTERPRISE);
		return Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : 30;
	}
	const raw = Number(process.env.INTERVIEW_PRACTICE_MONTHLY_LIMIT_INDIVIDUAL);
	return Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : 8;
};

const getMonthlyScreeningLimit = (tier) => {
	if (tier === "admin") return 9999;
	const raw = Number(process.env.SCREENING_MONTHLY_LIMIT_ENTERPRISE);
	return Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : 25;
};

const getStartOfCurrentMonth = () => {
	const now = new Date();
	return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0, 0));
};

// Strips markdown code fences and extracts the first JSON object from an LLM reply.
function parseJsonFromModel(rawText) {
	if (typeof rawText !== "string") return null;
	const trimmed = rawText.trim();
	const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
	const candidate = fenceMatch ? fenceMatch[1].trim() : trimmed;

	try {
		return JSON.parse(candidate);
	} catch {
		const start = candidate.indexOf("{");
		const end = candidate.lastIndexOf("}");
		if (start !== -1 && end > start) {
			try {
				return JSON.parse(candidate.slice(start, end + 1));
			} catch {
				return null;
			}
		}
		return null;
	}
}

// Mints a short-lived OpenAI Realtime ephemeral client secret server-side so
// OPENAI_API_KEY never touches the browser. Works on Vercel serverless functions
// because the browser opens WebRTC directly to OpenAI using the ephemeral token.
async function createRealtimeClientSecret({
	instructions,
	voice = getRealtimeVoice(),
	model = getRealtimeModel(),
	maxDurationSeconds = getMaxInterviewDurationSeconds(),
	safetyIdentifier,
}) {
	if (!process.env.OPENAI_API_KEY) {
		throw new GenerationError(
			503,
			"Voice interviews are not configured yet. Please try again later."
		);
	}

	const payload = {
		expires_after: {
			anchor: "created_at",
			seconds: 60,
		},
		session: {
			type: "realtime",
			model,
			instructions,
			output_modalities: ["audio"],
			audio: {
				input: {
					transcription: {
						model: "gpt-4o-mini-transcribe",
					},
					turn_detection: {
						type: "server_vad",
						threshold: 0.5,
						prefix_padding_ms: 300,
						silence_duration_ms: 700,
						create_response: true,
						interrupt_response: true,
					},
				},
				output: {
					voice,
				},
			},
		},
	};

	const headers = {
		Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
		"Content-Type": "application/json",
	};
	if (safetyIdentifier) {
		headers["OpenAI-Safety-Identifier"] = String(safetyIdentifier).slice(0, 128);
	}

	let response;
	try {
		response = await fetch(OPENAI_REALTIME_CLIENT_SECRETS_URL, {
			method: "POST",
			headers,
			body: JSON.stringify(payload),
		});
	} catch (err) {
		logError("Error creating OpenAI Realtime client secret:", 503, "connection_error");
		throw new GenerationError(
			503,
			"Unable to reach the live voice service right now. You can switch to Text Mode."
		);
	}

	let data = null;
	try {
		data = await response.json();
	} catch {
		data = null;
	}

	if (!response.ok || !data || !data.value) {
		const code = (data && data.error && (data.error.code || data.error.type)) || "realtime_error";
		logError("Error creating OpenAI Realtime client secret:", response.status, code);
		if (response.status === 429) {
			throw new GenerationError(
				429,
				"The live voice service is busy right now. Please wait a moment or use Text Mode."
			);
		}
		throw new GenerationError(
			502,
			"Could not start a live voice session right now. You can use Text Mode instead."
		);
	}

	return {
		clientSecret: data.value,
		expiresAt: data.expires_at || null,
		model,
		voice,
		maxDurationSeconds,
		webrtcUrl: OPENAI_REALTIME_WEBRTC_CALLS_URL,
	};
}

function buildPracticeInterviewerPrompt(session) {
	const typeLabels = {
		behavioral: "Behavioral (STAR method)",
		technical: "Technical / Role-specific",
		hiring_manager: "Hiring Manager Screen",
		case: "Case / Situational Problem Solving",
	};
	const questionList = (session.plannedQuestions || [])
		.map((q, idx) => `${idx + 1}. ${q.question} (Focus: ${q.focusArea || "Role fit"})`)
		.join("\n");

	return [
		`You are an experienced, realistic interviewer conducting a live mock interview for the ${session.roleTitle} role at ${session.company}.`,
		`Interview style: ${typeLabels[session.interviewType] || "Behavioral"}. Seniority level: ${session.difficulty || "mid"}.`,
		session.companyContext ? `Company & role context: ${session.companyContext}` : "",
		session.resumeContext
			? `Candidate background summary (for realistic tailoring): ${session.resumeContext.slice(0, 1800)}`
			: "",
		questionList ? `Target interview questions to cover naturally:\n${questionList}` : "",
		"Rules:",
		"- Greet the candidate warmly in 1-2 short sentences and ask Question 1 right away.",
		"- Ask ONE question at a time. Keep your spoken turns concise (2-3 sentences max).",
		"- Listen carefully and ask at most one brief, relevant follow-up when an answer is vague or lacks specifics/metrics.",
		"- Do NOT give feedback, scores, or coaching during the interview—stay in character until the candidate ends the session.",
		"- After covering the planned questions, thank the candidate and let them know they can click End Interview to view their scorecard.",
	]
		.filter(Boolean)
		.join("\n\n");
}

function buildScreeningInterviewerPrompt(campaign, candidate) {
	const mustHaves = (campaign.mustHaveQualifications || []).length
		? `Key must-have qualifications to probe naturally:\n- ${campaign.mustHaveQualifications.join("\n- ")}`
		: "";
	const questions = (campaign.questions || [])
		.map((q, idx) => `${idx + 1}. ${q}`)
		.join("\n");

	return [
		`You are a professional, friendly AI first-round screening interviewer representing ${campaign.companyName} for the ${campaign.roleTitle} position.`,
		`You are speaking with candidate ${candidate.candidateName}.`,
		campaign.jobDescription
			? `Role overview: ${campaign.jobDescription.slice(0, 1800)}`
			: "",
		mustHaves,
		questions ? `Structured screening questions to ask in order:\n${questions}` : "",
		candidate.resumeNotes
			? `Candidate provided background notes: ${candidate.resumeNotes.slice(0, 1200)}`
			: "",
		"Rules:",
		"- Greet the candidate by first name, explain briefly that this is a short first-round screening interview, and ask Question 1.",
		"- Ask ONE question at a time and keep your spoken turns concise (2-3 sentences max).",
		"- Ask brief clarifying follow-ups if needed to evaluate the must-have qualifications clearly.",
		"- Stay neutral, respectful, and fair. NEVER reveal scores, make hiring promises, or quote compensation/benefits not in the job description.",
		"- Once all screening questions are answered, thank the candidate warmly and tell them they can click Submit Interview to send their responses to the hiring team.",
	]
		.filter(Boolean)
		.join("\n\n");
}

module.exports = {
	OPENAI_REALTIME_CLIENT_SECRETS_URL,
	OPENAI_REALTIME_WEBRTC_CALLS_URL,
	getRealtimeModel,
	getRealtimeVoice,
	getMaxInterviewDurationSeconds,
	getMonthlyPracticeLimit,
	getMonthlyScreeningLimit,
	getStartOfCurrentMonth,
	parseJsonFromModel,
	createRealtimeClientSecret,
	buildPracticeInterviewerPrompt,
	buildScreeningInterviewerPrompt,
};
