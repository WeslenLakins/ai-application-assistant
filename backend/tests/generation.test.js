const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('module');
const express = require('express');
const jwt = require('jsonwebtoken');
const RealOpenAI = require('openai');
const http = require('node:http');

const fakeKey = 'test-openai-key';
process.env.OPENAI_API_KEY = fakeKey;
process.env.JWT_SECRET = 'test-jwt-secret';
delete process.env.OPENAI_MODEL;

let createImpl;
let calls = [];
let constructions = [];
let userExists = true;
let userError = null;
let saved = [];
let saveError = null;
const userId = '507f1f77bcf86cd799439011';

class MockOpenAI extends RealOpenAI {
	constructor(options) {
		super(options);
		constructions.push(options);
		this.chat.completions.create = async (request) => {
			calls.push(request);
			return createImpl(request);
		};
	}
}

const User = require('../models/userModel');
const Subscription = require('../models/subscriptionModel');
const models = {
	jobs: require('../models/jobModel'),
	resumes: require('../models/resumeModel'),
	scratch: require('../models/scratchResumeModel'),
};

const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
	if (request === 'openai') return MockOpenAI;
	return originalLoad.call(this, request, parent, isMain);
};
const openaiConfig = require('../config/openai');
const routes = {
	jobs: require('../routes/jobRoutes'),
	resumes: require('../routes/resumeRoutes'),
	scratch: require('../routes/scratchResumeRoutes'),
};
const { errorHandler } = require('../middleware/errorMiddleware');
Module._load = originalLoad;

User.findById = () => {
	const find = async () => {
		if (userError) throw userError;
		return userExists ? { _id: userId, id: userId, toString: () => userId } : null;
	};
	const promise = find();
	promise.select = () => promise;
	return promise;
};
models.jobs.count = async () => 0;
Subscription.findOne = () => ({ select: async () => null });

for (const [name, model] of Object.entries(models)) {
	model.create = async (data) => {
		if (saveError) throw saveError;
		saved.push({ name, data });
		return { _id: 'saved-id', ...data };
	};
	model.findById = async () => null;
}

const app = express();
app.use(express.json());
app.use('/api/jobs', routes.jobs);
app.use('/api/resumes', routes.resumes);
app.use('/api/scratch-resumes', routes.scratch);
app.use(errorHandler);

let server;
let baseUrl;
const token = jwt.sign({ id: userId }, process.env.JWT_SECRET);
const originalError = console.error;
let logs = [];

test.before(async () => {
	server = await new Promise((resolve) => {
		const s = app.listen(0, '127.0.0.1', () => resolve(s));
	});
	baseUrl = 'http://127.0.0.1:' + server.address().port;
	console.error = (...args) => logs.push(args);
});

test.after(async () => {
	console.error = originalError;
	await new Promise((resolve) => server.close(resolve));
});

test.beforeEach(() => {
	delete process.env.OPENAI_MODEL;
	calls = [];
	saved = [];
	logs = [];
	saveError = null;
	userError = null;
	userExists = true;
	createImpl = async () => ({ choices: [{ message: { content: 'Generated document' } }] });
});

const common = {
	jobTitle: 'Engineer',
	company: 'Example',
	location: 'Remote',
	jobDescription: 'Private job description',
};
const flows = [
	{ name: 'jobs', path: '/api/jobs/', output: 'coverLetter', body: { ...common, resume: 'Private resume' } },
	{ name: 'resumes', path: '/api/resumes/', output: 'newResume', body: { ...common, currentResume: 'Private resume' } },
	{
		name: 'scratch',
		path: '/api/scratch-resumes/',
		output: 'scratchResume',
		body: {
			...common,
			firstName: 'Test',
			lastName: 'User',
			email: 'test@example.com',
			work1Skills: [],
			work2Skills: [],
			work3Skills: [],
			work4Skills: [],
			work5Skills: [],
		},
	},
];

async function post(path, body, auth = token) {
	const headers = { Authorization: auth ? 'Bearer ' + auth : '' };
	if (!auth) delete headers.Authorization;
	if (body !== undefined) headers['Content-Type'] = 'application/json';
	const response = await fetch(baseUrl + path, {
		method: 'POST',
		headers,
		body: body === undefined ? undefined : JSON.stringify(body),
	});
	return { status: response.status, data: await response.json() };
}

function apiError(status, code, type = 'invalid_request_error') {
	return RealOpenAI.APIError.generate(
		status,
		{ error: { message: 'Sensitive details ' + fakeKey + ' Private resume', code, type } },
		undefined,
		{}
	);
}

function assertSafeLogs(extra = []) {
	const text = JSON.stringify(logs);
	for (const value of [fakeKey, 'Private resume', 'Private job description', 'Sensitive details', ...extra]) {
		assert.equal(text.includes(value), false, 'log should not contain ' + value);
	}
	for (const entry of logs) {
		assert.equal(entry.length, 2);
		assert.deepEqual(Object.keys(entry[1]).sort(), ['code', 'status']);
	}
}

test('uses the shared OpenAI client configuration', () => {
	assert.deepEqual(constructions, [{ apiKey: fakeKey, timeout: 60000, maxRetries: 1 }]);
	assert.equal(openaiConfig.openai.timeout, 60000);
	assert.equal(openaiConfig.openai.maxRetries, 1);
});

for (const flow of flows) {
	test(flow.name + ': generates and saves with the default model', async () => {
		const result = await post(flow.path, flow.body);
		assert.equal(result.status, 201);
		assert.equal(calls.length, 1);
		assert.equal(calls[0].model, 'gpt-6-luna');
		assert.equal(calls[0].messages[1].role, 'user');
		assert.match(calls[0].messages[1].content, /Private job description/);
		assert.equal(saved.length, 1);
		assert.equal(saved[0].data[flow.output], 'Generated document');
	});

	test(flow.name + ': supports a model override and treats an empty override as default', async () => {
		process.env.OPENAI_MODEL = 'custom-model';
		assert.equal((await post(flow.path, flow.body)).status, 201);
		process.env.OPENAI_MODEL = '';
		assert.equal((await post(flow.path, flow.body)).status, 201);
		assert.deepEqual(calls.map((c) => c.model), ['custom-model', 'gpt-6-luna']);
	});

	test(flow.name + ': rejects missing input and unauthenticated requests', async () => {
		for (const body of [{}, undefined]) {
			const result = await post(flow.path, body);
			assert.equal(result.status, 400);
			assert.deepEqual(Object.keys(result.data), ['message']);
		}
		for (const auth of [null, 'invalid-token']) {
			const result = await post(flow.path, flow.body, auth);
			assert.equal(result.status, 401);
			assert.equal(typeof result.data.message, 'string');
		}
		userExists = false;
		const missing = await post(flow.path, flow.body);
		assert.equal(missing.status, 401);
		assert.equal(calls.length, 0);
		assert.equal(saved.length, 0);
		assertSafeLogs(['invalid-token']);
	});

	const cases = [
		['invalid key', () => apiError(401, 'invalid_api_key'), 503],
		['permission denied', () => apiError(403, 'permission_denied'), 503],
		['retired model', () => apiError(404, 'model_not_found'), 503],
		['rate limit', () => apiError(429, 'rate_limit_exceeded'), 429],
		['quota exhausted', () => apiError(429, 'insufficient_quota'), 503],
		['input too long', () => apiError(400, 'context_length_exceeded'), 400],
		['upstream failure', () => apiError(500, 'server_error'), 502],
		['timeout', () => new RealOpenAI.APIConnectionTimeoutError(), 504],
		['connection failure', () => new RealOpenAI.APIConnectionError({ cause: Object.assign(new Error('Private resume'), { code: 'ECONNRESET' }) }), 503],
		['unknown error', () => new Error('Sensitive details ' + fakeKey), 502],
	];

	test(flow.name + ': maps OpenAI errors to safe JSON responses', async () => {
		for (const [label, makeError, expected] of cases) {
			logs = [];
			createImpl = async () => { throw makeError(); };
			const result = await post(flow.path, flow.body);
			assert.equal(result.status, expected, label);
			assert.deepEqual(Object.keys(result.data), ['message'], label);
			assert.equal(typeof result.data.message, 'string');
			assert.equal(JSON.stringify(result.data).includes(fakeKey), false);
			assert.equal(logs.length, 1, label);
			assertSafeLogs();
		}
		assert.equal(saved.length, 0);
	});

	test(flow.name + ': does not save empty model output', async () => {
		createImpl = async () => ({ choices: [{ message: { content: '' } }] });
		const result = await post(flow.path, flow.body);
		assert.equal(result.status, 502);
		assert.deepEqual(Object.keys(result.data), ['message']);
		assert.equal(saved.length, 0);
		assertSafeLogs();
	});

	test(flow.name + ': returns consistent database errors', async () => {
		saveError = Object.assign(new Error('Sensitive details Private resume'), { code: 11000 });
		let result = await post(flow.path, flow.body);
		assert.equal(result.status, 500);
		assert.deepEqual(Object.keys(result.data), ['message']);

		saveError = Object.assign(new Error('Private resume'), { name: 'ValidationError' });
		result = await post(flow.path, flow.body);
		assert.equal(result.status, 400);
		assert.deepEqual(Object.keys(result.data), ['message']);

		const response = await fetch(baseUrl + flow.path + userId, {
			headers: { Authorization: 'Bearer ' + token },
		});
		assert.equal(response.status, 404);
		assert.deepEqual(Object.keys(await response.json()), ['message']);

		userError = new Error('Sensitive details');
		const failed = await post(flow.path, flow.body);
		assert.equal(failed.status, 401);
		assertSafeLogs();
	});
}

test('scratch resume rejects invalid skill lists before calling OpenAI', async () => {
	const body = { ...flows[2].body };
	delete body.work1Skills;
	const result = await post(flows[2].path, body);
	assert.equal(result.status, 400);
	assert.equal(typeof result.data.message, 'string');
	assert.equal(calls.length, 0);
});

test('existing SDK sends the new model to a local Chat Completions server', async () => {
	let received;
	const local = http.createServer((req, res) => {
		let body = '';
		req.on('data', (chunk) => { body += chunk; });
		req.on('end', () => {
			received = { url: req.url, method: req.method, body: JSON.parse(body) };
			res.setHeader('Content-Type', 'application/json');
			res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: 'Local response' } }] }));
		});
	});
	await new Promise((resolve) => local.listen(0, '127.0.0.1', resolve));
	try {
		const client = new RealOpenAI({
			apiKey: fakeKey,
			timeout: 60000,
			maxRetries: 1,
			baseURL: 'http://127.0.0.1:' + local.address().port + '/v1',
		});
		const result = await client.chat.completions.create({
			model: openaiConfig.getModel(),
			messages: [{ role: 'user', content: 'Hello' }],
		});
		assert.equal(received.url, '/v1/chat/completions');
		assert.equal(received.method, 'POST');
		assert.equal(received.body.model, 'gpt-6-luna');
		assert.equal(result.choices[0].message.content, 'Local response');
	} finally {
		await new Promise((resolve) => local.close(resolve));
	}
});
