const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const express = require("express");

const seoRoutes = require("../routes/seoRoutes");
const { renderPostHtml, parsePostContent } = require("../utils/postContent");

function startServer() {
	const app = express();
	app.use(seoRoutes);
	app.use("/api/seo", seoRoutes);
	return new Promise((resolve) => {
		const server = app.listen(0, () => resolve(server));
	});
}

function get(server, path, headers = {}) {
	const { port } = server.address();
	return new Promise((resolve, reject) => {
		http
			.get({ port, path, headers }, (res) => {
				let body = "";
				res.on("data", (c) => (body += c));
				res.on("end", () => resolve({ status: res.statusCode, headers: res.headers, body }));
			})
			.on("error", reject);
	});
}

test("robots.txt points to the sitemap and disallows private routes", async () => {
	const server = await startServer();
	try {
		for (const path of ["/robots.txt", "/api/seo/robots.txt"]) {
			const res = await get(server, path);
			assert.equal(res.status, 200);
			assert.match(res.headers["content-type"], /text\/plain/);
			assert.match(res.body, /Sitemap: https:\/\/www\.aiapplicationassistant\.com\/sitemap\.xml/);
			assert.match(res.body, /Disallow: \/dashboard/);
			assert.match(res.body, /Disallow: \/api\//);
		}
	} finally {
		server.close();
	}
});

test("sitemap.xml lists public pages and excludes private routes when DB is unavailable", async () => {
	const server = await startServer();
	try {
		const res = await get(server, "/api/seo/sitemap.xml");
		assert.equal(res.status, 200);
		assert.match(res.headers["content-type"], /xml/);
		for (const p of ["/", "/about", "/contact", "/posts", "/register", "/login", "/terms", "/privacy", "/cookies"]) {
			const loc = "https://www.aiapplicationassistant.com" + (p === "/" ? "/" : p);
			assert.ok(res.body.includes("<loc>" + loc + "</loc>"), "missing " + p);
		}
		assert.ok(!res.body.includes("/dashboard"));
	} finally {
		server.close();
	}
});

test("prerender returns metadata and JSON-LD for the home page", async () => {
	const server = await startServer();
	try {
		const res = await get(server, "/api/seo/prerender?path=/");
		assert.equal(res.status, 200);
		assert.match(res.body, /<title>AI Application Assistant \|/);
		assert.match(res.body, /<link rel="canonical" href="https:\/\/www\.aiapplicationassistant\.com\/"/);
		assert.match(res.body, /"FAQPage"/);
		assert.match(res.body, /"SoftwareApplication"/);
	} finally {
		server.close();
	}
});

test("prerender marks unknown paths noindex", async () => {
	const server = await startServer();
	try {
		const res = await get(server, "/api/seo/prerender?path=/does-not-exist");
		assert.equal(res.status, 404);
		assert.match(res.body, /noindex/);
	} finally {
		server.close();
	}
});

test("server post renderer handles markdown and escapes HTML", () => {
	const html = renderPostHtml("## Head\n\n- <script>alert(1)</script>\n- [x](/register)\n- [bad](javascript:alert(1))");
	assert.match(html, /<h2>Head<\/h2>/);
	assert.ok(!html.includes("<script>"));
	assert.match(html, /<a href="\/register">x<\/a>/);
	assert.ok(!html.includes('href="javascript'));
	assert.deepEqual(parsePostContent("Heading Line\nSome sentence here."), [
		{ type: "h2", text: "Heading Line" },
		{ type: "p", text: "Some sentence here." },
	]);
});
