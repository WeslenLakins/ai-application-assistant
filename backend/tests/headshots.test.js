const test = require('node:test');
const timing = require('../common/headshotTiming');
const assert = require('node:assert/strict');
const Module = require('module');
const express = require('express');
const jwt = require('jsonwebtoken');

process.env.JWT_SECRET = 'test-jwt-secret';
process.env.REPLICATE_API_TOKEN = 'r8_test_token_not_real';
delete process.env.HEADSHOT_IMAGE_COUNT;

const STORAGE = 'https://firebasestorage.googleapis.com/v0/b/headshot-generator.appspot.com/o/images%2F';
const MODEL_URL = 'https://api.replicate.com/v1/models/flux-kontext-apps/professional-headshot/predictions';

let users = {};
let activeSubscribers = new Set();
let calls = [];
let createStatus = 201;
let finishOnCreate = true;
let predictions = {};
let nextId = 1;
let imageStatus = 200;
let clock = Date.parse('2026-12-31T03:00:00.000Z');
let sleeps = [];
let createPlan = [];
let pollPending = false;
let pollPlan = [];
let activeCreates = 0;
let maxActiveCreates = 0;
const originalNow = timing.now;
const originalSleep = timing.sleep;
timing.now = () => clock;
timing.sleep = async (ms) => { sleeps.push(ms); clock += ms; };

const jsonResponse = (status, body) => ({
	ok: status >= 200 && status < 300,
	status,
	headers: { get: () => 'application/json' },
	json: async () => body,
	buffer: async () => Buffer.from(JSON.stringify(body)),
});

const baseMockFetch = async (url, options = {}) => {
	url = String(url);
	calls.push({ url, options });
	if (url === MODEL_URL) {
		if (createStatus !== 201) return jsonResponse(createStatus, { detail: 'Insufficient credit r8_test_token_not_real' });
		const id = 'pred' + String(nextId++).padStart(20, '0');
		const body = JSON.parse(options.body);
		const prediction = {
			id,
			status: finishOnCreate ? 'succeeded' : 'processing',
			input: body.input,
			output: finishOnCreate ? 'https://replicate.delivery/xezq/out-' + id + '.jpg' : null,
			created_at: '2026-12-31T03:00:00.000Z',
			started_at: '2026-12-31T03:00:01.000Z',
			completed_at: finishOnCreate ? '2026-12-31T03:00:08.000Z' : null,
		};
		predictions[id] = prediction;
		return jsonResponse(201, prediction);
	}
	const m = url.match(/^https:\/\/api\.replicate\.com\/v1\/predictions\/([a-z0-9]+)$/);
	if (m) {
		const p = predictions[m[1]];
		if (!p) return jsonResponse(404, { detail: 'not found' });
		return jsonResponse(200, {
			...p,
			status: 'succeeded',
			output: 'https://replicate.delivery/xezq/out-' + p.id + '.jpg',
			completed_at: '2026-12-31T03:00:09.000Z',
		});
	}
	if (url.startsWith('https://replicate.delivery/')) {
		return {
			ok: imageStatus === 200,
			status: imageStatus,
			headers: { get: () => 'image/jpeg' },
			buffer: async () => Buffer.from([0xff, 0xd8, 0xff, 0xe0]),
		};
	}
	throw new Error('Unexpected fetch: ' + url);
};

const limitedResponse = (headers = {}, body = {}) => {
	const response = jsonResponse(429, body);
	response.headers = { get: (name) => headers[String(name).toLowerCase()] ?? null };
	return response;
};

const mockFetch = async (url, options = {}) => {
	url = String(url);
	if (url === MODEL_URL) {
		activeCreates++;
		maxActiveCreates = Math.max(maxActiveCreates, activeCreates);
		try {
			await new Promise((resolve) => setImmediate(resolve));
			const step = createPlan.length ? createPlan.shift() : null;
			if (step) {
				clock += step.duration || 0;
				if (step.throw) {
					calls.push({ url, options });
					throw new Error('network timeout');
				}
				if (step.status) {
					calls.push({ url, options });
					if (step.status === 429) return limitedResponse(step.headers, step.body);
					return jsonResponse(step.status, {});
				}
			}
			const response = await baseMockFetch(url, options);
			if (step && (step.pending || step.failed)) {
				const body = await response.json();
				body.status = step.pending ? 'processing' : 'failed';
				body.output = null;
				if (step.pending) body.completed_at = null;
				predictions[body.id] = body;
			}
			return response;
		} finally {
			activeCreates--;
		}
	}
	if (url.startsWith('https://api.replicate.com/v1/predictions/')) {
		const step = pollPlan.length ? pollPlan.shift() : null;
		if (step) {
			calls.push({ url, options });
			return limitedResponse(step.headers, step.body);
		}
		if (pollPending) {
			calls.push({ url, options });
			const id = url.split('/').pop();
			clock += 5000;
			return jsonResponse(200, { ...predictions[id], status: 'processing', output: null });
		}
	}
	return baseMockFetch(url, options);
};

const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
	if (request === 'node-fetch') return mockFetch;
	return originalLoad.call(this, request, parent, isMain);
};

const User = require('../models/userModel');
const Subscription = require('../models/subscriptionModel');
const leapAiRoutes = require('../routes/leapAiRoutes');
const { errorHandler } = require('../middleware/errorMiddleware');
Module._load = originalLoad;

User.findById = (id) => {
	const promise = Promise.resolve(users[id] || null);
	promise.select = () => promise;
	return promise;
};

Subscription.findOne = (query) => {
	const userIdInQuery = String(query.$and[0].userId);
	const result = activeSubscribers.has(userIdInQuery) ? { _id: 'sub' } : null;
	return { select: async () => result };
};

const app = express();
app.use(express.json());
app.use('/api/leap-ai', leapAiRoutes);
app.use(errorHandler);

let server;
let baseUrl;

const ids = {
	subscriber: '507f1f77bcf86cd799439011',
	free: '507f1f77bcf86cd799439012',
	admin: '507f1f77bcf86cd799439013',
	subscriber2: '507f1f77bcf86cd799439014',
};
const tokens = Object.fromEntries(
	Object.entries(ids).map(([k, id]) => [k, jwt.sign({ id }, process.env.JWT_SECRET)])
);

test.before(async () => {
	users = {
		[ids.subscriber]: { _id: ids.subscriber, id: ids.subscriber, name: 'Sub', isAdmin: false },
		[ids.free]: { _id: ids.free, id: ids.free, name: 'Free', isAdmin: false },
		[ids.admin]: { _id: ids.admin, id: ids.admin, name: 'Admin', isAdmin: true },
		[ids.subscriber2]: { _id: ids.subscriber2, id: ids.subscriber2, name: 'Sub Two', isAdmin: false },
	};
	activeSubscribers = new Set([ids.subscriber, ids.subscriber2]);
	server = await new Promise((resolve) => {
		const s = app.listen(0, '127.0.0.1', () => resolve(s));
	});
	baseUrl = 'http://127.0.0.1:' + server.address().port;
});

test.after(async () => {
	timing.now = originalNow;
	timing.sleep = originalSleep;
	await new Promise((resolve) => server.close(resolve));
});

test.beforeEach(() => {
	sleeps = [];
	createPlan = [];
	pollPlan = [];
	pollPending = false;
	activeCreates = 0;
	maxActiveCreates = 0;
	calls = [];
	createStatus = 201;
	finishOnCreate = true;
	imageStatus = 200;
	delete process.env.HEADSHOT_IMAGE_COUNT;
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
	const type = response.headers.get('content-type') || '';
	if (!type.includes('application/json')) {
		return { status: response.status, type, bytes: Buffer.from(await response.arrayBuffer()) };
	}
	let data = null;
	try {
		data = await response.json();
	} catch (e) {}
	return { status: response.status, data };
}

const photo = (i) => STORAGE + 'photo' + i + '.jpg?alt=media&token=t';
const headshotBody = (urls = [1, 2, 3, 4].map(photo), style = 'Professional Headshot', gender = 'female') => ({
	workflow_id: 'wkf_7vwHTbRuZ8qaNZ',
	input: {
		gender,
		image_style: style,
		sample_image_url: urls[0],
		sample_image_url_1: urls[1],
		sample_image_url_2: urls[2],
		sample_image_url_3: urls[3],
	},
});

const creates = () => calls.filter((c) => c.url === MODEL_URL);

test('headshots: unauthenticated requests get 401 and Replicate is not called', async () => {
	assert.equal((await call('POST', '/api/leap-ai', { body: headshotBody() })).status, 401);
	assert.equal((await call('GET', '/api/leap-ai/runs/rpl-pred00000000000000000001')).status, 401);
	assert.equal((await call('GET', '/api/leap-ai/access')).status, 401);
	assert.equal((await call('GET', '/api/leap-ai/image?url=https%3A%2F%2Freplicate.delivery%2Fx.jpg')).status, 401);
	assert.equal(calls.length, 0);
});

test('headshots: non-subscriber gets 402 and Replicate is not called', async () => {
	const res = await call('POST', '/api/leap-ai', { auth: tokens.free, body: headshotBody() });
	assert.equal(res.status, 402);
	assert.match(res.data.message, /subscription/i);
	assert.equal((await call('GET', '/api/leap-ai/runs/rpl-pred00000000000000000001', { auth: tokens.free })).status, 402);
	assert.equal((await call('GET', '/api/leap-ai/image?url=https%3A%2F%2Freplicate.delivery%2Fx.jpg', { auth: tokens.free })).status, 402);
	assert.equal(calls.length, 0);
});

test('headshots: access endpoint reports subscription status, admins allowed', async () => {
	assert.deepEqual((await call('GET', '/api/leap-ai/access', { auth: tokens.free })).data, { allowed: false });
	assert.deepEqual((await call('GET', '/api/leap-ai/access', { auth: tokens.subscriber })).data, { allowed: true });
	assert.deepEqual((await call('GET', '/api/leap-ai/access', { auth: tokens.admin })).data, { allowed: true });
});

test('headshots: subscriber gets 4 images by default, cycling through the uploaded photos', async () => {
	const res = await call('POST', '/api/leap-ai', { auth: tokens.subscriber, body: headshotBody() });
	assert.equal(res.status, 200);
	const started = creates();
	assert.equal(started.length, 4);
	const inputs = started.map((c) => JSON.parse(c.options.body).input);
	assert.deepEqual(inputs.map((i) => i.input_image), [1, 2, 3, 4].map(photo));
	for (const input of inputs) {
		assert.equal(input.gender, 'female');
		assert.equal(input.background, 'office');
		assert.equal(input.aspect_ratio, '1:1');
		assert.equal(input.output_format, 'jpg');
		assert.equal(typeof input.seed, 'number');
	}
	assert.equal(new Set(inputs.map((i) => i.seed)).size > 1, true);
	assert.equal(started[0].options.headers.Authorization, 'Bearer r8_test_token_not_real');
	assert.match(started[0].options.headers.Prefer, /^wait=\d+$/);
	assert.ok(!calls.some((c) => /tryleap/.test(c.url)));

	// Response keeps the workflow-run shape the headshot pages and Firestore use.
	assert.match(res.data.id, /^rpl-(pred\d{20}-){3}pred\d{20}$/);
	assert.equal(res.data.status, 'succeeded');
	assert.equal(res.data.input.gender, 'female');
	assert.equal(res.data.input.image_style, 'Professional Headshot');
	assert.equal(res.data.input.sample_image_url, photo(1));
	assert.equal(res.data.input.sample_image_url_3, photo(4));
	assert.equal(res.data.output.face_generations.length, 4);
	assert.ok(res.data.output.face_generations.every((u) => u.startsWith('https://replicate.delivery/')));
	assert.equal(res.data.created_at, '2026-12-31T03:00:00.000Z');
});

test('headshots: image count is configurable with HEADSHOT_IMAGE_COUNT', async () => {
	process.env.HEADSHOT_IMAGE_COUNT = '2';
	let res = await call('POST', '/api/leap-ai', { auth: tokens.subscriber2, body: headshotBody([photo(1)]) });
	assert.equal(res.status, 200);
	assert.equal(creates().length, 2);
	assert.deepEqual(creates().map((c) => JSON.parse(c.options.body).input.input_image), [photo(1), photo(1)]);
	assert.equal(res.data.output.face_generations.length, 2);

	calls = [];
	process.env.HEADSHOT_IMAGE_COUNT = '50';
	res = await call('POST', '/api/leap-ai', { auth: tokens.subscriber2, body: headshotBody() });
	assert.equal(creates().length, 8);
});

test('headshots: admin without subscription can generate', async () => {
	const res = await call('POST', '/api/leap-ai', { auth: tokens.admin, body: headshotBody() });
	assert.equal(res.status, 200);
});

test('headshots: styles map to backgrounds and gender "other" maps to none', async () => {
	const cases = [
		['Office Background', 'office'],
		['Studio Gray Background', 'gray'],
		['White Background', 'white'],
		['Dark Background', 'black'],
		['Astronaut', 'black'],
	];
	for (const [style, expected] of cases) {
		calls = [];
		const res = await call('POST', '/api/leap-ai', { auth: tokens.admin, body: headshotBody(undefined, style, 'other') });
		assert.equal(res.status, 200, style);
		const input = JSON.parse(creates()[0].options.body).input;
		assert.equal(input.background, expected, style);
		assert.equal(input.gender, 'none');
	}
});

test('headshots: photo URLs outside the app storage bucket are rejected', async () => {
	for (const bad of [
		'https://example.com/photo.jpg',
		'http://firebasestorage.googleapis.com/v0/b/headshot-generator.appspot.com/o/images%2Fa.jpg',
		'https://firebasestorage.googleapis.com/v0/b/someone-else.appspot.com/o/a.jpg',
		'https://169.254.169.254/latest/meta-data/',
	]) {
		calls = [];
		const res = await call('POST', '/api/leap-ai', { auth: tokens.admin, body: headshotBody([bad]) });
		assert.equal(res.status, 400, bad);
		assert.equal(calls.length, 0, bad);
	}
});

test('headshots: missing photos are rejected', async () => {
	const res = await call('POST', '/api/leap-ai', { auth: tokens.subscriber, body: { input: {} } });
	assert.equal(res.status, 400);
	assert.equal(calls.length, 0);
});

test('headshots: Replicate failure returns 502 without leaking details', async () => {
	createStatus = 402; // e.g. account out of credit
	const res = await call('POST', '/api/leap-ai', { auth: tokens.subscriber, body: headshotBody() });
	assert.equal(res.status, 502);
	assert.equal(res.data.message, 'Headshot generation failed, please try again.');
	assert.doesNotMatch(JSON.stringify(res.data), /r8_test_token|Insufficient credit/);
});

test('headshots: pending runs report running, and status later returns finished images', async () => {
	finishOnCreate = false;
	pollPending = true;
	const created = await call('POST', '/api/leap-ai', { auth: tokens.subscriber2, body: headshotBody() });
	assert.equal(created.status, 200);
	assert.equal(created.data.status, 'running');
	assert.deepEqual(created.data.output.face_generations, []);

	calls = [];
	pollPending = false;
	const res = await call('GET', '/api/leap-ai/runs/' + created.data.id, { auth: tokens.subscriber2 });
	assert.equal(res.status, 200);
	assert.equal(res.data.id, created.data.id);
	// Only the first prediction started before the time budget ran out.
	assert.equal(res.data.status, 'partial');
	assert.equal(res.data.requested_count, 4);
	assert.equal(res.data.output.face_generations.length, 1);
	assert.equal(res.data.ended_at, '2026-12-31T03:00:09.000Z');

	// A legacy run without a count suffix still works.
	const legacyId = 'rpl-' + Object.keys(predictions).slice(-1)[0];
	const legacy = await call('GET', '/api/leap-ai/runs/' + legacyId, { auth: tokens.subscriber2 });
	assert.equal(legacy.status, 200);
	assert.equal(legacy.data.status, 'succeeded');
});

test('headshots: runs from the retired Leap services return 410 without calling Replicate', async () => {
	for (const old of ['gen_7Hq2mVx9Lr4Kp8Tn3Wc6Yb1D', '3f2b1c9e-1111-2222-3333-444455556666', 'rpl-../secret']) {
		const res = await call('GET', '/api/leap-ai/runs/' + encodeURIComponent(old), { auth: tokens.subscriber });
		assert.equal(res.status, 410, old);
		assert.match(res.data.message, /retired/);
	}
	assert.equal(calls.length, 0);
});

test('headshots: image proxy streams Replicate output images only', async () => {
	const ok = await call('GET', '/api/leap-ai/image?url=' + encodeURIComponent('https://replicate.delivery/xezq/a.jpg'), { auth: tokens.subscriber });
	assert.equal(ok.status, 200);
	assert.equal(ok.type, 'image/jpeg');
	assert.equal(ok.bytes.length, 4);

	calls = [];
	for (const bad of ['https://example.com/a.jpg', 'https://replicate.delivery.example.com/a.jpg', 'http://replicate.delivery/a.jpg']) {
		const res = await call('GET', '/api/leap-ai/image?url=' + encodeURIComponent(bad), { auth: tokens.subscriber });
		assert.equal(res.status, 400, bad);
	}
	assert.equal(calls.length, 0);
});


// Separate users keep these tests under the app's per-user generation limit.
let extraUser = 0;
let extraToken;
function extraAdmin() {
	extraUser++;
	const id = (0x1000 + extraUser).toString(16).padStart(24, '0');
	users[id] = { _id: id, id, name: 'Extra Admin', isAdmin: true };
	extraToken = jwt.sign({ id }, process.env.JWT_SECRET);
}
test.beforeEach(() => extraAdmin());

test('headshots: predictions start sequentially with a gap between them', async () => {
	createPlan = [{ pending: true }];
	const res = await call('POST', '/api/leap-ai', { auth: extraToken, body: headshotBody() });
	assert.equal(res.status, 200);
	assert.equal(res.data.status, 'succeeded');
	assert.equal(maxActiveCreates, 1);
	assert.equal(creates().length, 4);
	assert.deepEqual(sleeps, [1000, 1000, 1000, 1000]);
	const firstPoll = calls.findIndex((c) => c.url.startsWith('https://api.replicate.com/v1/predictions/'));
	const createIndexes = calls.map((c, i) => c.url === MODEL_URL ? i : -1).filter((i) => i >= 0);
	assert.ok(firstPoll > createIndexes[0] && firstPoll < createIndexes[1]);
});

test('headshots: 429 retries use exponential backoff and honor Retry-After', async () => {
	createPlan = [
		{ status: 429 },
		{ status: 429 },
		{ status: 429, headers: { 'retry-after': '7' } },
	];
	const res = await call('POST', '/api/leap-ai', { auth: extraToken, body: headshotBody() });
	assert.equal(res.status, 200);
	assert.equal(res.data.status, 'succeeded');
	assert.equal(res.data.output.face_generations.length, 4);
	assert.equal(creates().length, 7);
	assert.deepEqual(sleeps, [1000, 2000, 7000, 1000, 1000, 1000]);
});

test('headshots: Retry-After HTTP dates and response-body delays are honored', async () => {
	process.env.HEADSHOT_IMAGE_COUNT = '1';
	createPlan = [{ status: 429, headers: { 'retry-after': new Date(clock + 10000).toUTCString() } }];
	let res = await call('POST', '/api/leap-ai', { auth: extraToken, body: headshotBody() });
	assert.equal(res.data.status, 'succeeded');
	assert.deepEqual(sleeps, [10000]);

	sleeps = [];
	createPlan = [{ status: 429, body: { retry_after: 3 } }];
	res = await call('POST', '/api/leap-ai', { auth: extraToken, body: headshotBody() });
	assert.equal(res.data.status, 'succeeded');
	assert.deepEqual(sleeps, [3000]);
});

test('headshots: exhausted 429 retries return and preserve a partial run', async () => {
	createPlan = [
		{},
		{ status: 429 },
		{ status: 429 },
		{ status: 429 },
		{ status: 429 },
	];
	const res = await call('POST', '/api/leap-ai', { auth: extraToken, body: headshotBody() });
	assert.equal(res.status, 200);
	assert.equal(creates().length, 5);
	assert.equal(res.data.status, 'partial');
	assert.equal(res.data.requested_count, 4);
	assert.equal(res.data.generated_count, 1);
	assert.equal(res.data.output.face_generations.length, 1);
	assert.equal(res.data.error, null);
	assert.deepEqual(sleeps, [1000, 1000, 2000, 4000]);

	const status = await call('GET', '/api/leap-ai/runs/' + res.data.id, { auth: extraToken });
	assert.equal(status.status, 200);
	assert.equal(status.data.id, res.data.id);
	assert.equal(status.data.status, 'partial');
	assert.equal(status.data.requested_count, 4);
});

test('headshots: persistent 429 with no images returns the existing safe error', async () => {
	createStatus = 429;
	const res = await call('POST', '/api/leap-ai', { auth: extraToken, body: headshotBody() });
	assert.equal(res.status, 502);
	assert.equal(creates().length, 4);
	assert.equal(res.data.message, 'Headshot generation failed, please try again.');
	assert.doesNotMatch(JSON.stringify(res.data), /r8_test_token|Insufficient credit/);
});

test('headshots: time budget and long Retry-After return completed images', async () => {
	let started = clock;
	createPlan = [{ duration: 60000 }, { duration: 60000 }, { duration: 58000 }];
	let res = await call('POST', '/api/leap-ai', { auth: extraToken, body: headshotBody() });
	assert.equal(res.status, 200);
	assert.equal(res.data.status, 'partial');
	assert.equal(res.data.output.face_generations.length, 3);
	assert.ok(clock - started < 300000);

	calls = [];
	sleeps = [];
	started = clock;
	createPlan = [{}, { status: 429, headers: { 'retry-after': '300' } }];
	res = await call('POST', '/api/leap-ai', { auth: extraToken, body: headshotBody() });
	assert.equal(res.data.status, 'partial');
	assert.equal(res.data.output.face_generations.length, 1);
	assert.equal(creates().length, 2);
	assert.ok(clock - started < 10000);
});

test('headshots: failed predictions mark a run partial; network errors are not retried', async () => {
	createPlan = [{ failed: true }, { throw: true }];
	const res = await call('POST', '/api/leap-ai', { auth: extraToken, body: headshotBody() });
	assert.equal(res.status, 200);
	assert.equal(creates().length, 4);
	assert.equal(res.data.status, 'partial');
	assert.equal(res.data.output.face_generations.length, 2);

	const status = await call('GET', '/api/leap-ai/runs/' + res.data.id, { auth: extraToken });
	assert.equal(status.status, 200);
	assert.equal(status.data.status, 'partial');
});

test('headshots: status checks retry 429 responses', async () => {
	process.env.HEADSHOT_IMAGE_COUNT = '1';
	const created = await call('POST', '/api/leap-ai', { auth: extraToken, body: headshotBody() });
	sleeps = [];
	pollPlan = [{ headers: { 'retry-after': '2' } }];
	const res = await call('GET', '/api/leap-ai/runs/' + created.data.id, { auth: extraToken });
	assert.equal(res.status, 200);
	assert.equal(res.data.status, 'succeeded');
	assert.deepEqual(sleeps, [2000]);
});
