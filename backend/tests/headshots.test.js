const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('module');
const express = require('express');
const jwt = require('jsonwebtoken');

process.env.JWT_SECRET = 'test-jwt-secret';
process.env.LEAPAI_API_KEY = 'leap_test_key_not_real';
delete process.env.LEAPAI_HEADSHOT_MODEL;
delete process.env.LEAPAI_HEADSHOT_COUNT;

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);
const STORAGE = 'https://firebasestorage.googleapis.com/v0/b/headshot-generator.appspot.com/o/images%2F';

let users = {};
let activeSubscribers = new Set();
let calls = [];
let photoBytes = JPEG;
let leapGenerationStatus = 201;
let generationRecord = null;

const jsonResponse = (status, body) => ({
	ok: status >= 200 && status < 300,
	status,
	json: async () => body,
	buffer: async () => Buffer.from(JSON.stringify(body)),
});

const mockFetch = async (url, options = {}) => {
	url = String(url);
	calls.push({ url, options });
	if (url.startsWith(STORAGE)) {
		return { ok: true, status: 200, buffer: async () => photoBytes, json: async () => ({}) };
	}
	if (url.startsWith('https://api.tryleap.ai/v1/files?')) {
		const n = calls.filter((c) => c.url.startsWith('https://api.tryleap.ai/v1/files?')).length;
		return jsonResponse(200, { id: 'file_' + String(n).padStart(24, 'a'), url: 'https://api.tryleap.ai/files/in' + n });
	}
	if (url === 'https://api.tryleap.ai/v1/generations') {
		if (leapGenerationStatus !== 201) return jsonResponse(leapGenerationStatus, { error: { code: 'insufficient_credits' } });
		const body = JSON.parse(options.body);
		generationRecord = {
			id: 'gen_7Hq2mVx9Lr4Kp8Tn3Wc6Yb1D',
			status: 'queued',
			input: body.input,
			output: [],
			created_at: '2026-12-30T18:00:00.000Z',
			started_at: null,
			completed_at: null,
		};
		return jsonResponse(201, generationRecord);
	}
	if (url.startsWith('https://api.tryleap.ai/v1/generations/')) {
		return jsonResponse(200, {
			...generationRecord,
			status: 'succeeded',
			started_at: '2026-12-30T18:00:01.000Z',
			completed_at: '2026-12-30T18:00:40.000Z',
			output: [
				{ type: 'image', url: 'https://api.tryleap.ai/files/out1' },
				{ type: 'image', url: 'https://api.tryleap.ai/files/out2' },
			],
		});
	}
	if (/^https:\/\/api\.tryleap\.ai\/v1\/files\/file_/.test(url)) {
		return jsonResponse(200, { id: url.split('/').pop(), url: 'https://api.tryleap.ai/files/signed-' + url.slice(-2) });
	}
	throw new Error('Unexpected fetch: ' + url);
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
};
const tokens = Object.fromEntries(
	Object.entries(ids).map(([k, id]) => [k, jwt.sign({ id }, process.env.JWT_SECRET)])
);

test.before(async () => {
	users = {
		[ids.subscriber]: { _id: ids.subscriber, id: ids.subscriber, name: 'Sub', isAdmin: false },
		[ids.free]: { _id: ids.free, id: ids.free, name: 'Free', isAdmin: false },
		[ids.admin]: { _id: ids.admin, id: ids.admin, name: 'Admin', isAdmin: true },
	};
	activeSubscribers = new Set([ids.subscriber]);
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
	photoBytes = JPEG;
	leapGenerationStatus = 201;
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

const headshotBody = (urls = [1, 2, 3, 4].map((i) => STORAGE + 'photo' + i + '.jpg?alt=media&token=t')) => ({
	workflow_id: 'wkf_7vwHTbRuZ8qaNZ',
	input: {
		gender: 'female',
		image_style: 'Professional Headshot',
		sample_image_url: urls[0],
		sample_image_url_1: urls[1],
		sample_image_url_2: urls[2],
		sample_image_url_3: urls[3],
	},
});

const leapCalls = () => calls.filter((c) => c.url.startsWith('https://api.tryleap.ai/'));

test('headshots: unauthenticated requests get 401 and Leap is not called', async () => {
	assert.equal((await call('POST', '/api/leap-ai', { body: headshotBody() })).status, 401);
	assert.equal((await call('GET', '/api/leap-ai/runs/gen_7Hq2mVx9Lr4Kp8Tn3Wc6Yb1D')).status, 401);
	assert.equal((await call('GET', '/api/leap-ai/access')).status, 401);
	assert.equal(calls.length, 0);
});

test('headshots: non-subscriber gets 402 and nothing is sent to Leap or Storage', async () => {
	const res = await call('POST', '/api/leap-ai', { auth: tokens.free, body: headshotBody() });
	assert.equal(res.status, 402);
	assert.match(res.data.message, /subscription/i);
	const status = await call('GET', '/api/leap-ai/runs/gen_7Hq2mVx9Lr4Kp8Tn3Wc6Yb1D', { auth: tokens.free });
	assert.equal(status.status, 402);
	assert.equal(calls.length, 0);
});

test('headshots: access endpoint reports subscription status, admins allowed', async () => {
	assert.deepEqual((await call('GET', '/api/leap-ai/access', { auth: tokens.free })).data, { allowed: false });
	assert.deepEqual((await call('GET', '/api/leap-ai/access', { auth: tokens.subscriber })).data, { allowed: true });
	assert.deepEqual((await call('GET', '/api/leap-ai/access', { auth: tokens.admin })).data, { allowed: true });
});

test('headshots: subscriber photos are uploaded to Leap and a headshot generation is started', async () => {
	const res = await call('POST', '/api/leap-ai', { auth: tokens.subscriber, body: headshotBody() });
	assert.equal(res.status, 200);
	assert.equal(calls.filter((c) => c.url.startsWith(STORAGE)).length, 4);
	const uploads = calls.filter((c) => c.url.startsWith('https://api.tryleap.ai/v1/files?'));
	assert.equal(uploads.length, 4);
	assert.equal(uploads[0].options.headers['Content-Type'], 'image/jpeg');
	assert.equal(uploads[0].options.headers['x-api-key'], 'leap_test_key_not_real');
	const gen = calls.find((c) => c.url === 'https://api.tryleap.ai/v1/generations');
	const body = JSON.parse(gen.options.body);
	assert.equal(body.model, 'leap/headshot@5');
	assert.equal(body.input.photos.length, 4);
	assert.ok(body.input.photos.every((id) => /^file_[0-9A-Za-z]{24}$/.test(id)));
	assert.equal(body.input.style, 'corporate');
	assert.equal(body.input.n, 4);
	assert.deepEqual(Object.keys(body).sort(), ['input', 'model']);
	assert.ok(gen.options.headers['Idempotency-Key']);
	assert.ok(!calls.some((c) => c.url.includes('api.workflows.tryleap.ai')));

	// Response keeps the workflow-run shape the headshot pages and Firestore use.
	assert.equal(res.data.id, 'gen_7Hq2mVx9Lr4Kp8Tn3Wc6Yb1D');
	assert.equal(res.data.status, 'queued');
	assert.equal(res.data.input.gender, 'female');
	assert.equal(res.data.input.image_style, 'Professional Headshot');
	assert.equal(res.data.input.sample_image_url, STORAGE + 'photo1.jpg?alt=media&token=t');
	assert.equal(res.data.input.sample_image_url_3, STORAGE + 'photo4.jpg?alt=media&token=t');
	assert.deepEqual(res.data.output.face_generations, []);
});

test('headshots: admin without subscription can generate', async () => {
	const res = await call('POST', '/api/leap-ai', { auth: tokens.admin, body: headshotBody() });
	assert.equal(res.status, 200);
});

test('headshots: style choices map to Leap backdrops', async () => {
	for (const [style, expected] of [['Astronaut', 'creative'], ['Futuristic', 'city']]) {
		calls = [];
		const body = headshotBody();
		body.input.image_style = style;
		const res = await call('POST', '/api/leap-ai', { auth: tokens.admin, body });
		assert.equal(res.status, 200);
		const gen = calls.find((c) => c.url === 'https://api.tryleap.ai/v1/generations');
		assert.equal(JSON.parse(gen.options.body).input.style, expected);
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
		assert.equal(leapCalls().length, 0, bad);
	}
});

test('headshots: missing photos are rejected', async () => {
	const res = await call('POST', '/api/leap-ai', { auth: tokens.admin, body: { input: {} } });
	assert.equal(res.status, 400);
	assert.equal(calls.length, 0);
});

test('headshots: non-image and oversized photos are rejected before calling Leap', async () => {
	photoBytes = Buffer.from('<html>not an image</html>');
	let res = await call('POST', '/api/leap-ai', { auth: tokens.admin, body: headshotBody() });
	assert.equal(res.status, 400);
	assert.equal(leapCalls().length, 0);

	calls = [];
	photoBytes = Buffer.concat([JPEG, Buffer.alloc(4 * 1024 * 1024)]);
	res = await call('POST', '/api/leap-ai', { auth: tokens.admin, body: headshotBody() });
	assert.equal(res.status, 400);
	assert.match(res.data.message, /4 MB/);
	assert.equal(leapCalls().length, 0);
});

test('headshots: Leap failure returns 502 without leaking details', async () => {
	leapGenerationStatus = 402; // e.g. Leap account out of credit
	const res = await call('POST', '/api/leap-ai', { auth: tokens.subscriber, body: headshotBody() });
	assert.equal(res.status, 502);
	assert.equal(res.data.message, 'Headshot generation failed, please try again.');
	assert.doesNotMatch(JSON.stringify(res.data), /leap_test_key|insufficient_credits/);
});

test('headshots: status returns generated images in the legacy shape', async () => {
	await call('POST', '/api/leap-ai', { auth: tokens.subscriber, body: headshotBody() });
	calls = [];
	const res = await call('GET', '/api/leap-ai/runs/gen_7Hq2mVx9Lr4Kp8Tn3Wc6Yb1D', { auth: tokens.subscriber });
	assert.equal(res.status, 200);
	assert.equal(res.data.status, 'succeeded');
	assert.equal(res.data.ended_at, '2026-12-30T18:00:40.000Z');
	assert.deepEqual(res.data.output.face_generations, [
		'https://api.tryleap.ai/files/out1',
		'https://api.tryleap.ai/files/out2',
	]);
	assert.equal(Object.keys(res.data.input).filter((k) => k.startsWith('sample_image_url')).length, 4);
});

test('headshots: runs from the retired Workflows API return 410 without calling Leap', async () => {
	const res = await call('GET', '/api/leap-ai/runs/3f2b1c9e-1111-2222-3333-444455556666', { auth: tokens.subscriber });
	assert.equal(res.status, 410);
	assert.match(res.data.message, /retired/);
	assert.equal(calls.length, 0);
});
