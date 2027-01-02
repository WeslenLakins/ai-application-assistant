const test = require("node:test");
const assert = require("node:assert/strict");
const Module = require("module");
const express = require("express");
const jwt = require("jsonwebtoken");
const RealOpenAI = require("openai");

process.env.OPENAI_API_KEY = "test-openai-key";
process.env.JWT_SECRET = "test-jwt-secret";
delete process.env.OPENAI_MODEL;
delete process.env.OPENAI_REALTIME_MODEL;

const freeUserId = "507f1f77bcf86cd799439011";
const individualUserId = "507f1f77bcf86cd799439012";
const enterpriseUserId = "507f1f77bcf86cd799439013";
const adminUserId = "507f1f77bcf86cd799439014";

const INDIVIDUAL_PRICE_ID = "price_1O8mdbIk6DJgRlZPCaCUn3kj";
const ENTERPRISE_PRICE_ID = "price_1OFqWAIk6DJgRlZPLVEWLscp";

const users = {
	[freeUserId]: { _id: freeUserId, name: "Free User", email: "free@example.com", isAdmin: false },
	[individualUserId]: { _id: individualUserId, name: "Ind User", email: "ind@example.com", isAdmin: false },
	[enterpriseUserId]: { _id: enterpriseUserId, name: "Ent User", email: "ent@example.com", isAdmin: false },
	[adminUserId]: { _id: adminUserId, name: "Admin User", email: "admin@example.com", isAdmin: true },
};

let subscriptionsByUser = {};
let practiceSessions = [];
let campaigns = [];
let candidates = [];
let openaiCalls = [];
let realtimeFetchCalls = [];
let nextOpenAIReply = null;

class MockOpenAI extends RealOpenAI {
	constructor(options) {
		super(options);
		this.chat.completions.create = async (request) => {
			openaiCalls.push(request);
			const content = typeof nextOpenAIReply === "function" ? nextOpenAIReply(request) : nextOpenAIReply;
			return { choices: [{ message: { content } }] };
		};
	}
}

const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
	if (request === "openai") return MockOpenAI;
	return originalLoad.call(this, request, parent, isMain);
};

const User = require("../models/userModel");
const Subscription = require("../models/subscriptionModel");
const Job = require("../models/jobModel");
const InterviewSession = require("../models/interviewSessionModel");
const ScreeningCampaign = require("../models/screeningCampaignModel");
const ScreeningCandidate = require("../models/screeningCandidateModel");

// Mock fetch for OpenAI Realtime client_secrets endpoint
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, options = {}) => {
	if (String(url) === "https://api.openai.com/v1/realtime/client_secrets") {
		const parsedBody = options.body ? JSON.parse(options.body) : null;
		realtimeFetchCalls.push({
			url: String(url),
			headers: options.headers,
			body: parsedBody,
		});
		return {
			ok: true,
			status: 200,
			json: async () => ({
				value: "ek_test_ephemeral_secret_123",
				expires_at: Math.floor(Date.now() / 1000) + 60,
				session: { id: "sess_test_1" },
			}),
		};
	}
	return realFetch(url, options);
};

// Mock Mongoose models in-memory
User.findById = (id) => ({
	select: async () => users[String(id)] || null,
});

Subscription.findOne = (query) => {
	const userId = query && query.$and && query.$and[0] && query.$and[0].userId;
	const sub = subscriptionsByUser[String(userId)] || null;
	return {
		select: async () => sub,
	};
};

Job.findOne = async () => null;

function wrapDoc(store, doc) {
	doc.save = async () => {
		const idx = store.findIndex((d) => String(d._id) === String(doc._id));
		if (idx === -1) store.push(doc);
		else store[idx] = doc;
		return doc;
	};
	return doc;
}

function makeQueryResult(items) {
	const arr = [...items];
	return {
		select() { return this; },
		sort() { return this; },
		limit() { return Promise.resolve(arr); },
		then(resolve, reject) { return Promise.resolve(arr).then(resolve, reject); },
	};
}

let idCounter = 1;
const nextId = () => "507f1f77bcf86cd79944" + String(idCounter++).padStart(4, "0");

InterviewSession.find = (q) =>
	makeQueryResult(practiceSessions.filter((s) => String(s.user) === String(q.user)));
InterviewSession.countDocuments = async (q) =>
	practiceSessions.filter((s) => String(s.user) === String(q.user)).length;
InterviewSession.create = async (data) => {
	const doc = wrapDoc(practiceSessions, {
		_id: nextId(),
		transcript: [],
		realtimeSessionCount: 0,
		durationSeconds: 0,
		createdAt: new Date(),
		...data,
	});
	practiceSessions.push(doc);
	return doc;
};
InterviewSession.findOne = async (q) =>
	practiceSessions.find(
		(s) => String(s._id) === String(q._id) && String(s.user) === String(q.user)
	) || null;
InterviewSession.findOneAndDelete = async (q) => {
	const idx = practiceSessions.findIndex(
		(s) => String(s._id) === String(q._id) && String(s.user) === String(q.user)
	);
	if (idx === -1) return null;
	return practiceSessions.splice(idx, 1)[0];
};

ScreeningCampaign.find = (q) =>
	makeQueryResult(campaigns.filter((c) => String(c.user) === String(q.user)));
ScreeningCampaign.create = async (data) => {
	const doc = wrapDoc(campaigns, {
		_id: nextId(),
		inviteToken: "tok_" + nextId(),
		completedCount: 0,
		status: "active",
		createdAt: new Date(),
		...data,
	});
	campaigns.push(doc);
	return doc;
};
ScreeningCampaign.findOne = (q) => {
	let match = null;
	if (q.inviteToken) {
		match = campaigns.find((c) => c.inviteToken === q.inviteToken) || null;
	} else {
		match =
			campaigns.find(
				(c) => String(c._id) === String(q._id) && String(c.user) === String(q.user)
			) || null;
	}
	return {
		select: async () => match,
		then(resolve, reject) { return Promise.resolve(match).then(resolve, reject); },
	};
};
ScreeningCampaign.updateOne = async (q, update) => {
	const match = campaigns.find((c) => String(c._id) === String(q._id));
	if (match && update && update.$inc && update.$inc.completedCount) {
		match.completedCount = (match.completedCount || 0) + update.$inc.completedCount;
	}
	return { modifiedCount: match ? 1 : 0 };
};
ScreeningCampaign.findOneAndDelete = async (q) => {
	const idx = campaigns.findIndex(
		(c) => String(c._id) === String(q._id) && String(c.user) === String(q.user)
	);
	if (idx === -1) return null;
	return campaigns.splice(idx, 1)[0];
};

ScreeningCandidate.find = (q) =>
	makeQueryResult(candidates.filter((c) => String(c.campaign) === String(q.campaign)));
ScreeningCandidate.countDocuments = async (q) =>
	candidates.filter((c) => String(c.owner) === String(q.owner)).length;
ScreeningCandidate.create = async (data) => {
	const doc = wrapDoc(candidates, {
		_id: nextId(),
		sessionSecret: "sec_" + nextId(),
		transcript: [],
		realtimeSessionCount: 0,
		durationSeconds: 0,
		createdAt: new Date(),
		...data,
	});
	candidates.push(doc);
	return doc;
};
ScreeningCandidate.findOne = async (q) =>
	candidates.find(
		(c) => String(c._id) === String(q._id) && String(c.campaign) === String(q.campaign)
	) || null;
ScreeningCandidate.deleteMany = async (q) => {
	candidates = candidates.filter((c) => String(c.campaign) !== String(q.campaign));
};

const interviewRoutes = require("../routes/interviewRoutes");
const screeningRoutes = require("../routes/screeningRoutes");
const { errorHandler } = require("../middleware/errorMiddleware");

const app = express();
app.use(express.json());
app.use("/api/interviews", interviewRoutes);
app.use("/api/screening", screeningRoutes);
app.use(errorHandler);

let server;
let baseUrl;

function authHeader(id) {
	return { Authorization: "Bearer " + jwt.sign({ id }, process.env.JWT_SECRET) };
}

test.before(async () => {
	await new Promise((resolve) => {
		server = app.listen(0, "127.0.0.1", () => {
			const { port } = server.address();
			baseUrl = `http://127.0.0.1:${port}`;
			resolve();
		});
	});
});

test.after(async () => {
	globalThis.fetch = realFetch;
	Module._load = originalLoad;
	if (server) {
		await new Promise((resolve) => server.close(resolve));
	}
});

test.beforeEach(() => {
	subscriptionsByUser = {
		[individualUserId]: { _id: "sub_ind", priceId: INDIVIDUAL_PRICE_ID, subscriptionStatus: "active" },
		[enterpriseUserId]: { _id: "sub_ent", priceId: ENTERPRISE_PRICE_ID, subscriptionStatus: "active" },
	};
	practiceSessions = [];
	campaigns = [];
	candidates = [];
	openaiCalls = [];
	realtimeFetchCalls = [];
	nextOpenAIReply = JSON.stringify({
		companyContext: "Stripe values rigorous engineering and clear customer impact.",
		questions: [
			{ question: "Tell me about a system you scaled.", focusArea: "Architecture", whatGoodLooksLike: "Clear metrics." },
			{ question: "Describe a tough debugging session.", focusArea: "Problem Solving", whatGoodLooksLike: "Systematic root cause." },
			{ question: "How do you prioritize reliability vs speed?", focusArea: "Judgment", whatGoodLooksLike: "Balanced tradeoffs." },
		],
	});
});

test("Tier gating: Practice requires Individual+ (401 logged out, 402 free, 200 individual/enterprise/admin)", async () => {
	const rUnauth = await realFetch(`${baseUrl}/api/interviews/practice`);
	assert.equal(rUnauth.status, 401);

	const rFree = await realFetch(`${baseUrl}/api/interviews/practice`, { headers: authHeader(freeUserId) });
	assert.equal(rFree.status, 402);
	const freeBody = await rFree.json();
	assert.equal(freeBody.requiredTier, "individual");

	const rInd = await realFetch(`${baseUrl}/api/interviews/practice`, { headers: authHeader(individualUserId) });
	assert.equal(rInd.status, 200);

	const rEnt = await realFetch(`${baseUrl}/api/interviews/practice`, { headers: authHeader(enterpriseUserId) });
	assert.equal(rEnt.status, 200);

	const rAdmin = await realFetch(`${baseUrl}/api/interviews/practice`, { headers: authHeader(adminUserId) });
	assert.equal(rAdmin.status, 200);
});

test("Tier gating: Business Screening requires Enterprise (401 logged out, 402 free, 402 individual, 200 enterprise/admin)", async () => {
	const rUnauth = await realFetch(`${baseUrl}/api/screening/campaigns`);
	assert.equal(rUnauth.status, 401);

	const rFree = await realFetch(`${baseUrl}/api/screening/campaigns`, { headers: authHeader(freeUserId) });
	assert.equal(rFree.status, 402);
	const freeBody = await rFree.json();
	assert.equal(freeBody.requiredTier, "enterprise");

	const rInd = await realFetch(`${baseUrl}/api/screening/campaigns`, { headers: authHeader(individualUserId) });
	assert.equal(rInd.status, 402);
	const indBody = await rInd.json();
	assert.equal(indBody.requiredTier, "enterprise");
	assert.equal(indBody.currentTier, "individual");

	const rEnt = await realFetch(`${baseUrl}/api/screening/campaigns`, { headers: authHeader(enterpriseUserId) });
	assert.equal(rEnt.status, 200);

	const rAdmin = await realFetch(`${baseUrl}/api/screening/campaigns`, { headers: authHeader(adminUserId) });
	assert.equal(rAdmin.status, 200);
});

test("Applicant Practice full flow: create plan, mint Realtime ephemeral secret, text fallback, and evaluate scorecard", async () => {
	// 1. Create practice session
	const createRes = await realFetch(`${baseUrl}/api/interviews/practice`, {
		method: "POST",
		headers: { "Content-Type": "application/json", ...authHeader(individualUserId) },
		body: JSON.stringify({
			company: "Stripe",
			roleTitle: "Senior Backend Engineer",
			interviewType: "technical",
			difficulty: "senior",
			jobDescription: "Build reliable payments APIs.",
		}),
	});
	assert.equal(createRes.status, 201);
	const created = await createRes.json();
	assert.equal(created.session.company, "Stripe");
	assert.equal(created.session.plannedQuestions.length, 3);
	const sessionId = created.session._id;

	// 2. Mint ephemeral Realtime client secret (never exposes OPENAI_API_KEY)
	const rtRes = await realFetch(`${baseUrl}/api/interviews/practice/${sessionId}/realtime-session`, {
		method: "POST",
		headers: { "Content-Type": "application/json", ...authHeader(individualUserId) },
	});
	assert.equal(rtRes.status, 200);
	const rtBody = await rtRes.json();
	assert.equal(rtBody.clientSecret, "ek_test_ephemeral_secret_123");
	assert.equal(rtBody.model, "gpt-realtime-2.1-mini");
	assert.equal(rtBody.webrtcUrl, "https://api.openai.com/v1/realtime/calls");
	assert.ok(!JSON.stringify(rtBody).includes("test-openai-key"));
	assert.equal(realtimeFetchCalls.length, 1);
	assert.equal(realtimeFetchCalls[0].body.session.model, "gpt-realtime-2.1-mini");
	assert.equal(realtimeFetchCalls[0].body.session.audio.input.turn_detection.type, "server_vad");

	// 3. Complete session & evaluate transcript
	nextOpenAIReply = JSON.stringify({
		overallScore: 86,
		summary: "Strong technical depth and clear STAR structure.",
		categoryScores: { roleFit: 88, communication: 85, specificity: 84, companyAlignment: 87 },
		strengths: ["Quantified latency improvements by 40%."],
		improvements: ["Tie scalability tradeoffs more directly to payments reliability."],
		questionFeedback: [
			{ question: "Tell me about a system you scaled.", assessment: "Clear metrics.", tip: "Add failure-mode details.", score: 86 },
		],
	});

	const completeRes = await realFetch(`${baseUrl}/api/interviews/practice/${sessionId}/complete`, {
		method: "POST",
		headers: { "Content-Type": "application/json", ...authHeader(individualUserId) },
		body: JSON.stringify({
			durationSeconds: 320,
			mode: "voice",
			transcript: [
				{ speaker: "interviewer", text: "Tell me about a system you scaled." },
				{ speaker: "candidate", text: "I led a billing pipeline migration that cut p99 latency by 40%." },
			],
		}),
	});
	assert.equal(completeRes.status, 200);
	const completed = await completeRes.json();
	assert.equal(completed.session.status, "completed");
	assert.equal(completed.session.scorecard.overallScore, 86);
	assert.equal(completed.session.scorecard.categoryScores.roleFit, 88);
	assert.equal(completed.session.scorecard.strengths.length, 1);
});

test("Business Screening full flow: create campaign, public candidate invite, privacy of score, max-candidate cap, and paused rejection", async () => {
	// 1. Enterprise user creates a campaign with maxCandidates = 1
	const campRes = await realFetch(`${baseUrl}/api/screening/campaigns`, {
		method: "POST",
		headers: { "Content-Type": "application/json", ...authHeader(enterpriseUserId) },
		body: JSON.stringify({
			companyName: "Acme Corp",
			roleTitle: "Account Executive",
			jobDescription: "Enterprise B2B SaaS sales role.",
			mustHaveQualifications: ["3+ years B2B SaaS closing experience", "Quota attainment track record"],
			questions: [
				"Walk us through your recent enterprise SaaS sales quota attainment.",
				"Describe a complex deal you closed from discovery to signature.",
			],
			maxCandidates: 1,
			passScoreThreshold: 75,
		}),
	});
	assert.equal(campRes.status, 201);
	const { campaign } = await campRes.json();
	assert.ok(campaign.inviteToken);

	// 2. Public candidate loads invite page without auth
	const pubRes = await realFetch(`${baseUrl}/api/screening/public/${campaign.inviteToken}`);
	assert.equal(pubRes.status, 200);
	const pubBody = await pubRes.json();
	assert.equal(pubBody.accepting, true);
	assert.equal(pubBody.companyName, "Acme Corp");

	// 3. Candidate must accept consent to start
	const noConsentRes = await realFetch(`${baseUrl}/api/screening/public/${campaign.inviteToken}/start`, {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({
			candidateName: "Jordan Lee",
			candidateEmail: "jordan@example.com",
			consentAccepted: false,
		}),
	});
	assert.equal(noConsentRes.status, 400);

	// 4. Candidate starts screening session
	const startRes = await realFetch(`${baseUrl}/api/screening/public/${campaign.inviteToken}/start`, {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({
			candidateName: "Jordan Lee",
			candidateEmail: "jordan@example.com",
			consentAccepted: true,
		}),
	});
	assert.equal(startRes.status, 201);
	const started = await startRes.json();
	assert.ok(started.sessionId);
	assert.ok(started.sessionSecret);

	// 5. Wrong session secret is rejected on realtime-session
	const badSecretRes = await realFetch(
		`${baseUrl}/api/screening/public/${campaign.inviteToken}/sessions/${started.sessionId}/realtime-session`,
		{
			method: "POST",
			headers: { "Content-Type": "application/json", "x-screening-secret": "wrong-secret" },
		}
	);
	assert.equal(badSecretRes.status, 401);

	// 6. Valid session secret mints ephemeral token
	const goodRtRes = await realFetch(
		`${baseUrl}/api/screening/public/${campaign.inviteToken}/sessions/${started.sessionId}/realtime-session`,
		{
			method: "POST",
			headers: { "Content-Type": "application/json", "x-screening-secret": started.sessionSecret },
		}
	);
	assert.equal(goodRtRes.status, 200);

	// 7. Candidate completes screening — response MUST NOT leak private hiring score/evaluation
	nextOpenAIReply = JSON.stringify({
		overallScore: 91,
		recommendation: "strong_advance",
		summary: "Exceeded quota for 4 consecutive quarters.",
		strengths: ["130% quota attainment"],
		redFlags: [],
		mustHaveResults: [
			{ requirement: "3+ years B2B SaaS closing experience", met: "yes", evidence: "5 years closing mid-market & enterprise." },
		],
	});

	const completeRes = await realFetch(
		`${baseUrl}/api/screening/public/${campaign.inviteToken}/sessions/${started.sessionId}/complete`,
		{
			method: "POST",
			headers: { "Content-Type": "application/json", "x-screening-secret": started.sessionSecret },
			body: JSON.stringify({
				durationSeconds: 240,
				transcript: [
					{ speaker: "interviewer", text: "Walk us through your quota attainment." },
					{ speaker: "candidate", text: "I have 5 years of B2B SaaS closing experience and hit 130% quota last year." },
				],
			}),
		}
	);
	assert.equal(completeRes.status, 200);
	const completeBody = await completeRes.json();
	assert.equal(completeBody.status, "completed");
	assert.equal(completeBody.evaluation, undefined);
	assert.equal(completeBody.overallScore, undefined);
	assert.equal(completeBody.recommendation, undefined);

	// 8. Max-candidate cap (1) now rejects a second candidate
	const secondRes = await realFetch(`${baseUrl}/api/screening/public/${campaign.inviteToken}/start`, {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({
			candidateName: "Second Applicant",
			candidateEmail: "second@example.com",
			consentAccepted: true,
		}),
	});
	assert.equal(secondRes.status, 403);

	// 9. Enterprise owner sees full evaluation & recommendation in campaign detail
	const detailRes = await realFetch(`${baseUrl}/api/screening/campaigns/${campaign._id}`, {
		headers: authHeader(enterpriseUserId),
	});
	assert.equal(detailRes.status, 200);
	const detail = await detailRes.json();
	assert.equal(detail.candidates.length, 1);
	assert.equal(detail.candidates[0].evaluation.overallScore, 91);
	assert.equal(detail.candidates[0].evaluation.recommendation, "strong_advance");

	// 10. Pausing campaign rejects public availability
	const pauseRes = await realFetch(`${baseUrl}/api/screening/campaigns/${campaign._id}`, {
		method: "PATCH",
		headers: { "Content-Type": "application/json", ...authHeader(enterpriseUserId) },
		body: JSON.stringify({ status: "paused", maxCandidates: 10 }),
	});
	assert.equal(pauseRes.status, 200);

	const pausedPubRes = await realFetch(`${baseUrl}/api/screening/public/${campaign.inviteToken}`);
	assert.equal(pausedPubRes.status, 200);
	const pausedPubBody = await pausedPubRes.json();
	assert.equal(pausedPubBody.accepting, false);
	assert.match(pausedPubBody.unavailableReason, /paused/i);
});
