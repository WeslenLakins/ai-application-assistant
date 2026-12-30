const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('module');
const express = require('express');
const jwt = require('jsonwebtoken');
const RealOpenAI = require('openai');

process.env.OPENAI_API_KEY = 'test-openai-key';
process.env.JWT_SECRET = 'test-jwt-secret';
process.env.HUNTER_API_KEY = 'test-hunter-key';
delete process.env.OPENAI_MODEL;

const userId = '507f1f77bcf86cd799439011';
const otherJobId = '507f1f77bcf86cd799439099';

let users = {};
let activeSubscribers = new Set();
let subscriptionQueries = [];
let openaiCalls = [];
let openaiReply = JSON.stringify({ subject: 'Coffee chat?', body: 'Hello,\n\nWould you be open to a short chat?\n\nBest,\nAAA Test' });
let drafts = [];
let hunterCalls = [];

class MockOpenAI extends RealOpenAI {
	constructor(options) {
		super(options);
		this.chat.completions.create = async (request) => {
			openaiCalls.push(request);
			return { choices: [{ message: { content: openaiReply } }] };
		};
	}
}

const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
	if (request === 'openai') return MockOpenAI;
	if (request === 'node-fetch') {
		return Promise.resolve({
			default: async (url) => {
				hunterCalls.push(String(url).replace(/api_key=[^&]*/, 'api_key=REDACTED'));
				return {
					ok: true,
					status: 200,
					json: async () => ({ data: { domain: 'example.com', organization: 'Example', emails: [{ value: 'pat@example.com', first_name: 'Pat' }] } }),
				};
			},
		});
	}
	return originalLoad.call(this, request, parent, isMain);
};

const User = require('../models/userModel');
const Subscription = require('../models/subscriptionModel');
const Job = require('../models/jobModel');
const Resume = require('../models/resumeModel');
const ScratchResume = require('../models/scratchResumeModel');
const OutreachDraft = require('../models/outreachDraftModel');
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, options) => {
	if (String(url).startsWith('https://api.hunter.io/')) {
		hunterCalls.push(String(url).replace(/api_key=[^&]*/, 'api_key=REDACTED'));
		return {
			ok: true,
			status: 200,
			json: async () => ({ data: { domain: 'example.com', organization: 'Example', emails: [{ value: 'pat@example.com', first_name: 'Pat' }] } }),
		};
	}
	return realFetch(url, options);
};
const domainRoutes = require('../routes/domainSearchRoutes');
const outreachRoutes = require('../routes/outreachRoutes');
const jobRoutes = require('../routes/jobRoutes');

const { errorHandler } = require('../middleware/errorMiddleware');
Module._load = originalLoad;

User.findById = (id) => {
	const promise = Promise.resolve(users[id] || null);
	promise.select = () => promise;
	return promise;
};

Subscription.findOne = (query) => {
	subscriptionQueries.push(query);
	const userIdInQuery = String(query.$and[0].userId);
	const result = activeSubscribers.has(userIdInQuery) ? { _id: 'sub' } : null;
	return { select: async () => result };
};

Job.count = async () => 0;
Job.create = async (data) => ({ _id: 'job-id', ...data });
Job.findOne = async (query) =>
	String(query._id) === otherJobId && String(query.user) === userId
		? { jobTitle: 'Analyst', company: 'Example Co', location: 'Remote', jobDescription: 'Analyze data', coverLetter: 'Dear team' }
		: null;
Resume.findOne = async () => null;
ScratchResume.findOne = async () => null;

OutreachDraft.create = async (data) => {
	const doc = { _id: 'draft-' + (drafts.length + 1), ...data };
	drafts.push(doc);
	return doc;
};
OutreachDraft.find = (query) => ({
	sort: () => ({
		limit: async () => drafts.filter((d) => String(d.user) === String(query.user)),
	}),
});

const app = express();
app.use(express.json());
app.use('/api/domain-search', domainRoutes);
app.use('/api/outreach', outreachRoutes);
app.use('/api/jobs', jobRoutes);
app.use(errorHandler);

let server;
let baseUrl;

const ids = {
	subscriber: '507f1f77bcf86cd799439011',
	free: '507f1f77bcf86cd799439012',
	admin: '507f1f77bcf86cd799439013',
};
const tokens = Object.fromEntries(
	Object.entries(ids).map(([k, id]) => [k, jwt.sign({ id }, process.env.JWT_SECRET)])
);

test.before(async () => {
	users = {
		[ids.subscriber]: { _id: ids.subscriber, id: ids.subscriber, name: 'Sub Scriber', isAdmin: false },
		[ids.free]: { _id: ids.free, id: ids.free, name: 'Free User', isAdmin: false },
		[ids.admin]: { _id: ids.admin, id: ids.admin, name: 'Admin', isAdmin: true },
	};
	activeSubscribers = new Set([ids.subscriber]);
	server = await new Promise((resolve) => {
		const s = app.listen(0, '127.0.0.1', () => resolve(s));
	});
	baseUrl = 'http://127.0.0.1:' + server.address().port;
	// Let the dynamic node-fetch import settle.
	await new Promise((r) => setTimeout(r, 50));
});

test.after(async () => {
	await new Promise((resolve) => server.close(resolve));
});

test.beforeEach(() => {
	openaiCalls = [];
	hunterCalls = [];
	subscriptionQueries = [];
});

async function call(method, path, { auth, body } = {}) {
	const headers = {};
	if (auth) headers.Authorization = 'Bearer ' + auth;
	if (body !== undefined) headers['Content-Type'] = 'application/json';
	const response = await fetch(baseUrl + path, {
		method,
		headers,
		body: body === undefined ? undefined : JSON.stringify(body),
	});
	let data = null;
	try {
		data = await response.json();
	} catch (e) {}
	return { status: response.status, data };
}

const draftBody = {
	purpose: 'networking',
	contact: { email: 'pat@example.com', firstName: 'Pat', position: 'Engineer' },
	company: 'Example',
	domain: 'example.com',
	note: 'Met at a meetup',
};

test('contact search: unauthenticated request gets 401', async () => {
	const res = await call('POST', '/api/domain-search', { body: { domain: 'example.com' } });
	assert.equal(res.status, 401);
	assert.equal(hunterCalls.length, 0);
});

test('contact search: non-subscriber gets 402 and Hunter is not called', async () => {
	const res = await call('POST', '/api/domain-search', { auth: tokens.free, body: { domain: 'example.com' } });
	assert.equal(res.status, 402);
	assert.match(res.data.message, /subscription/i);
	assert.equal(hunterCalls.length, 0);
});

test('contact search: subscriber is allowed', async () => {
	const res = await call('POST', '/api/domain-search', { auth: tokens.subscriber, body: { domain: 'example.com' } });
	assert.equal(res.status, 200);
	assert.equal(res.data.emails.length, 1);
	assert.equal(hunterCalls.length, 1);
	const q = subscriptionQueries[0];
	assert.deepEqual(q.$and[1].$or, [{ subscriptionStatus: 'active' }, { subscriptionStatus: 'trialing' }]);
	assert.ok(q.$and[2].endDate.$gte instanceof Date);
});

test('contact search: admin without subscription is allowed', async () => {
	const res = await call('POST', '/api/domain-search', { auth: tokens.admin, body: { domain: 'example.com' } });
	assert.equal(res.status, 200);
});

test('outreach: unauthenticated request gets 401', async () => {
	const res = await call('POST', '/api/outreach', { body: draftBody });
	assert.equal(res.status, 401);
	assert.equal(openaiCalls.length, 0);
});

test('outreach: non-subscriber gets 402 and OpenAI is not called', async () => {
	const res = await call('POST', '/api/outreach', { auth: tokens.free, body: draftBody });
	assert.equal(res.status, 402);
	assert.match(res.data.message, /subscription/i);
	assert.equal(openaiCalls.length, 0);
	const list = await call('GET', '/api/outreach', { auth: tokens.free });
	assert.equal(list.status, 402);
});

test('outreach: subscriber gets a saved draft from the default model', async () => {
	const before = drafts.length;
	const res = await call('POST', '/api/outreach', { auth: tokens.subscriber, body: draftBody });
	assert.equal(res.status, 201);
	assert.equal(res.data.subject, 'Coffee chat?');
	assert.match(res.data.body, /short chat/);
	assert.equal(drafts.length, before + 1);
	assert.equal(String(drafts.at(-1).user), ids.subscriber);
	assert.equal(openaiCalls.length, 1);
	assert.equal(openaiCalls[0].model, 'gpt-6-luna');
	const prompt = openaiCalls[0].messages.map((m) => m.content).join('\n');
	assert.match(prompt, /Do not invent facts about the contact/);
	assert.match(prompt, /between 90 and 140 words/);
	assert.match(prompt, /Name the contact's company explicitly in the email body: Example/);
	assert.match(prompt, /contact's position in the email body: Engineer/);
	assert.match(prompt, /Hello Pat," or "Hi Pat,"/);
	assert.match(prompt, /sender's exact name on a new line: Sub Scriber/);
	assert.match(prompt, /I hope this email finds you well/);
	assert.match(prompt, /First name: Pat/);
	assert.match(prompt, /networking or informational chat/);
	assert.match(prompt, /Met at a meetup/);
});

test('outreach: missing contact fields are handled', async () => {
	const res = await call('POST', '/api/outreach', {
		auth: tokens.subscriber,
		body: { purpose: 'referral', contact: { email: 'sam@example.com' } },
	});
	assert.equal(res.status, 201);
	const prompt = openaiCalls[0].messages[1].content;
	assert.doesNotMatch(prompt, /First name:/);
	assert.match(prompt, /neutral greeting/);
	assert.equal(drafts.at(-1).contactName, '');
});

test('outreach: invalid purpose is rejected', async () => {
	const res = await call('POST', '/api/outreach', {
		auth: tokens.subscriber,
		body: { ...draftBody, purpose: 'spam' },
	});
	assert.equal(res.status, 400);
	assert.equal(openaiCalls.length, 0);
});

test('outreach: saved document context must belong to the user', async () => {
	const ok = await call('POST', '/api/outreach', {
		auth: tokens.subscriber,
		body: { ...draftBody, contextType: 'job', contextId: otherJobId },
	});
	assert.equal(ok.status, 201);
	assert.match(openaiCalls[0].messages[1].content, /Dear team/);

	const missing = await call('POST', '/api/outreach', {
		auth: tokens.subscriber,
		body: { ...draftBody, contextType: 'resume', contextId: otherJobId },
	});
	assert.equal(missing.status, 400);
});

test('outreach: plain-text model reply still yields subject and body', async () => {
	openaiReply = 'Subject: Following up\n\nHello Pat,\n\nJust checking in.';
	const res = await call('POST', '/api/outreach', { auth: tokens.subscriber, body: { ...draftBody, purpose: 'followup' } });
	openaiReply = JSON.stringify({ subject: 'Coffee chat?', body: 'Hello,\n\nWould you be open to a short chat?\n\nBest,\nAAA Test' });
	assert.equal(res.status, 201);
	assert.equal(res.data.subject, 'Following up');
	assert.match(res.data.body, /Just checking in/);
});

test('outreach access endpoint reports subscription status', async () => {
	assert.equal((await call('GET', '/api/outreach/access')).status, 401);
	assert.deepEqual((await call('GET', '/api/outreach/access', { auth: tokens.free })).data, { allowed: false });
	assert.deepEqual((await call('GET', '/api/outreach/access', { auth: tokens.subscriber })).data, { allowed: true });
	assert.deepEqual((await call('GET', '/api/outreach/access', { auth: tokens.admin })).data, { allowed: true });
});

test('outreach: saved drafts are listed for the owner only', async () => {
	const res = await call('GET', '/api/outreach', { auth: tokens.subscriber });
	assert.equal(res.status, 200);
	assert.ok(res.data.length > 0);
	assert.ok(res.data.every((d) => String(d.user) === ids.subscriber));
});

test('cover letter free tier is unchanged: non-subscriber can still create a cover letter', async () => {
	const res = await call('POST', '/api/jobs/', {
		auth: tokens.free,
		body: { jobTitle: 'Analyst', company: 'Example', location: 'Remote', jobDescription: 'Analyze', resume: 'Resume' },
	});
	assert.equal(res.status, 201);
});

test('outreach prompt: uses context details and falls back to the search domain', () => {
	const { buildPrompt } = require('../controllers/outreachController');
	const base = {
		purpose: 'referral',
		contact: { firstName: '', lastName: '', position: '', department: '' },
		company: '',
		domain: 'example.com',
		note: '',
		senderName: 'Alex Morgan',
	};
	const withContext = buildPrompt({ ...base, context: 'Resume: Ran weekly email newsletters.' });
	assert.match(withContext, /Name the contact's company explicitly in the email body: example.com/);
	assert.match(withContext, /Include 1–2 concrete details/);
	assert.match(withContext, /Ran weekly email newsletters/);
	assert.match(withContext, /neutral greeting/);
	assert.doesNotMatch(withContext, /contact's position in the email body/);

	const withoutContext = buildPrompt({ ...base, context: '' });
	assert.match(withoutContext, /No saved document was selected/);
	assert.doesNotMatch(withoutContext, /Include 1–2 concrete details/);
});

test('outreach route: mismatched saved companies become background only', async () => {
	const res = await call('POST', '/api/outreach', {
		auth: tokens.subscriber,
		body: { ...draftBody, purpose: 'followup', company: 'Other Company', domain: 'other.org', contextType: 'job', contextId: otherJobId },
	});
	assert.equal(res.status, 201);
	const prompt = openaiCalls[0].messages[1].content;
	assert.match(prompt, /saved document written for a different company \(Example Co\)/);
	assert.match(prompt, /Frame the entire ask around the contact's own company, Other Company/);
	assert.match(prompt, /Purpose: request a short networking or informational chat/);
	assert.doesNotMatch(prompt, /Purpose: follow up on a job application/);
	assert.match(prompt, /at most ONE short courtesy line/);

	openaiCalls = [];
	const same = await call('POST', '/api/outreach', {
		auth: tokens.subscriber,
		body: { ...draftBody, purpose: 'followup', company: 'Example Co', domain: 'example.com', contextType: 'job', contextId: otherJobId },
	});
	assert.equal(same.status, 201);
	assert.match(openaiCalls[0].messages[1].content, /Purpose: follow up on a job application/);
	assert.doesNotMatch(openaiCalls[0].messages[1].content, /different company/);
});

test('outreach: company matching ignores common suffixes, casing, and domains', () => {
	const { isCompanyMismatch } = require('../controllers/outreachController');
	assert.equal(isCompanyMismatch('Example Co', 'Example', 'example.com'), false);
	assert.equal(isCompanyMismatch('Example, Inc.', '', 'https://www.example.com'), false);
	assert.equal(isCompanyMismatch('Example Co', '', 'jobs.example.co.uk'), false);
	assert.equal(isCompanyMismatch('Fictional Studio', 'Example Co', 'example.com'), true);
	assert.equal(isCompanyMismatch('Fictional Studio', '', ''), false);
});
