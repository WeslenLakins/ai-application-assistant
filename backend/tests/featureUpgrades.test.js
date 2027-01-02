const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('module');
const express = require('express');
const jwt = require('jsonwebtoken');
const RealOpenAI = require('openai');

process.env.OPENAI_API_KEY = 'test-openai-key';
process.env.JWT_SECRET = 'test-jwt-secret';
delete process.env.OPENAI_MODEL;

const ownerId = '507f1f77bcf86cd799439011';
const otherId = '507f1f77bcf86cd799439012';

let calls = [];
class MockOpenAI extends RealOpenAI {
	constructor(options) {
		super(options);
		this.chat.completions.create = async (request) => {
			calls.push(request);
			return { choices: [{ message: { content: 'Generated document' } }] };
		};
	}
}

const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
	if (request === 'openai') return MockOpenAI;
	return originalLoad.call(this, request, parent, isMain);
};
const prompts = require('../common/documentPrompts');
const jobRoutes = require('../routes/jobRoutes');
const resumeRoutes = require('../routes/resumeRoutes');
const scratchRoutes = require('../routes/scratchResumeRoutes');
const { buildPrompt } = require('../controllers/outreachController');
const { errorHandler } = require('../middleware/errorMiddleware');
Module._load = originalLoad;

const User = require('../models/userModel');
const Subscription = require('../models/subscriptionModel');
const Job = require('../models/jobModel');
const Resume = require('../models/resumeModel');
const ScratchResume = require('../models/scratchResumeModel');

const users = {
	[ownerId]: { _id: ownerId, id: ownerId, name: 'Owner', isAdmin: false },
	[otherId]: { _id: otherId, id: otherId, name: 'Other', isAdmin: false },
};
User.findById = (id) => {
	const p = Promise.resolve(users[String(id)] || null);
	p.select = () => p;
	return p;
};
Subscription.findOne = () => ({ select: async () => null });
Job.count = async () => 0;

let docs = {};
let updates = [];
const docId = '507f1f77bcf86cd7994390aa';

function fakeDoc(owner, fields) {
	const doc = {
		_id: docId,
		user: { toString: () => owner },
		...fields,
		async save() {
			updates.push({ ...this });
			return this;
		},
	};
	return doc;
}

Job.create = async (data) => ({ _id: docId, ...data });
Resume.create = async (data) => ({ _id: docId, ...data });
ScratchResume.create = async (data) => ({ _id: docId, ...data });
Job.findById = async (id) => (String(id) === docId ? docs.job : null);
Resume.findById = async (id) => (String(id) === docId ? docs.resume : null);
ScratchResume.findById = async (id) => (String(id) === docId ? docs.scratch : null);
Job.findByIdAndUpdate = async (id, update) => {
	updates.push(update);
	return { ...docs.job, ...update };
};

const app = express();
app.use(express.json());
app.use('/api/jobs', jobRoutes);
app.use('/api/resumes', resumeRoutes);
app.use('/api/scratch-resumes', scratchRoutes);
app.use(errorHandler);

let server;
let baseUrl;
const token = (id) => jwt.sign({ id }, process.env.JWT_SECRET);

test.before(async () => {
	server = await new Promise((resolve) => {
		const s = app.listen(0, '127.0.0.1', () => resolve(s));
	});
	baseUrl = 'http://127.0.0.1:' + server.address().port;
});
test.after(async () => {
	await new Promise((resolve) => server.close(resolve));
});
test.beforeEach(() => {
	calls = [];
	updates = [];
	docs = {
		job: fakeDoc(ownerId, { coverLetter: 'Old letter' }),
		resume: fakeDoc(ownerId, { newResume: 'Old resume' }),
		scratch: fakeDoc(ownerId, { scratchResume: 'Old scratch' }),
	};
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

const jobBody = {
	jobTitle: 'Engineer',
	company: 'Example',
	location: 'Remote',
	jobDescription: 'Build things',
	resume: 'My resume',
};
const scratchBody = {
	...jobBody,
	firstName: 'Test',
	lastName: 'User',
	email: 'test@example.com',
	work1Company: 'Acme',
	work1Title: 'Analyst',
	work1Skills: [],
	work2Skills: [],
	work3Skills: [],
	work4Skills: [],
	work5Skills: [],
};

// Prompt builders
test('cover letter prompt: default tone, structure, and no invented facts', () => {
	const p = prompts.buildCoverLetterPrompt(jobBody);
	assert.match(p, /Tone: professional/);
	assert.match(p, /Never add metrics/);
	assert.match(p, /250 to 400 words/);
	assert.match(p, /Job Description:\nBuild things/);
	assert.match(p, /My resume/);
});

test('cover letter prompt: each tone changes the tone instruction, unknown tones fall back', () => {
	assert.match(prompts.buildCoverLetterPrompt({ ...jobBody, tone: 'formal' }), /Tone: formal and polished/);
	assert.match(prompts.buildCoverLetterPrompt({ ...jobBody, tone: 'concise' }), /Tone: concise and direct/);
	assert.match(prompts.buildCoverLetterPrompt({ ...jobBody, tone: 'enthusiastic' }), /Tone: enthusiastic/);
	assert.match(prompts.buildCoverLetterPrompt({ ...jobBody, tone: 'toString' }), /Tone: professional/);
});

test('resume prompts: ATS formatting and no fabricated metrics', () => {
	const revised = prompts.buildResumeRevisionPrompt({ ...jobBody, currentResume: 'Old resume text' });
	const scratch = prompts.buildScratchResumePrompt(scratchBody);
	for (const p of [revised, scratch]) {
		assert.match(p, /applicant tracking systems/);
		assert.match(p, /Never add metrics/);
		assert.doesNotMatch(p, /likely did/);
		assert.doesNotMatch(p, /30%/);
	}
	assert.match(revised, /Old resume text/);
	assert.match(scratch, /Employer: Acme \| Location: .*Title: Analyst/);
	assert.match(scratch, /Name: Test User/);
	assert.doesNotMatch(scratch, /school1:/);
});

test('cover letter route: tone is passed to the prompt and invalid tones are rejected', async () => {
	let r = await call('POST', '/api/jobs/', { auth: token(ownerId), body: { ...jobBody, tone: 'formal' } });
	assert.equal(r.status, 201);
	assert.match(calls[0].messages[1].content, /Tone: formal and polished/);

	r = await call('POST', '/api/jobs/', { auth: token(ownerId), body: jobBody });
	assert.equal(r.status, 201);
	assert.match(calls[1].messages[1].content, /Tone: professional/);

	r = await call('POST', '/api/jobs/', { auth: token(ownerId), body: { ...jobBody, tone: 'silly' } });
	assert.equal(r.status, 400);
	assert.equal(calls.length, 2);
});

// Editing saved documents
const editCases = [
	{ name: 'cover letter', path: '/api/jobs/' + docId, field: 'coverLetter' },
	{ name: 'revised resume', path: '/api/resumes/' + docId, field: 'newResume' },
	{ name: 'scratch resume', path: '/api/scratch-resumes/' + docId, field: 'scratchResume' },
];

for (const c of editCases) {
	test(c.name + ' edit: owner can save edited text, other fields are ignored', async () => {
		const r = await call('PUT', c.path, {
			auth: token(ownerId),
			body: { [c.field]: 'Edited text\r\nSecond line', user: otherId, jobTitle: 'Hacked' },
		});
		assert.equal(r.status, 200);
		assert.equal(r.data[c.field], 'Edited text\nSecond line');
		assert.equal(updates.length, 1);
		if (updates[0].user) assert.equal(updates[0].user.toString(), ownerId);
		assert.notEqual(updates[0].jobTitle, 'Hacked');
		assert.equal(calls.length, 0);
	});

	test(c.name + ' edit: requires login, ownership, valid id, and non-empty text', async () => {
		let r = await call('PUT', c.path, { body: { [c.field]: 'x' } });
		assert.equal(r.status, 401);

		r = await call('PUT', c.path, { auth: token(otherId), body: { [c.field]: 'x' } });
		assert.equal(r.status, 401);

		r = await call('PUT', c.path.replace(docId, 'not-an-id'), { auth: token(ownerId), body: { [c.field]: 'x' } });
		assert.equal(r.status, 404);

		r = await call('PUT', c.path.replace(docId, '507f1f77bcf86cd7994390bb'), { auth: token(ownerId), body: { [c.field]: 'x' } });
		assert.equal(r.status, 404);

		r = await call('PUT', c.path, { auth: token(ownerId), body: { [c.field]: '   ' } });
		assert.equal(r.status, 400);

		r = await call('PUT', c.path, { auth: token(ownerId), body: { [c.field]: 'a'.repeat(30001) } });
		assert.equal(r.status, 400);

		assert.equal(updates.length, 0);
	});
}

// Outreach purposes
const outreachBase = {
	contact: { firstName: 'Pat', position: 'Engineering Manager' },
	company: 'Example',
	domain: 'example.com',
	note: '',
	context: '',
	contextCompany: '',
	senderName: 'Sam',
};

test('outreach prompt: hiring manager and follow-up purposes', () => {
	const hiring = buildPrompt({ ...outreachBase, purpose: 'hiringManager' });
	assert.match(hiring, /hiring manager/);
	assert.match(hiring, /hiring decision/);

	const checkin = buildPrompt({ ...outreachBase, purpose: 'checkin' });
	assert.match(checkin, /follow-up to an earlier outreach email/);
	assert.match(checkin, /50 to 90 words/);

	const networking = buildPrompt({ ...outreachBase, purpose: 'networking' });
	assert.doesNotMatch(networking, /50 to 90 words/);
});

test('outreach prompt: mismatched saved document keeps hiring manager note from claiming history', () => {
	const p = buildPrompt({
		...outreachBase,
		purpose: 'hiringManager',
		context: 'Saved resume for Analyst at Other Co.',
		contextCompany: 'Other Co',
	});
	assert.match(p, /request a short networking or informational chat/);
	assert.doesNotMatch(p, /hiring decision/);
});
