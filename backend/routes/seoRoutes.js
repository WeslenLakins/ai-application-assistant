const express = require("express");
const mongoose = require("mongoose");
const router = express.Router();
const Post = require("../models/postModel");
const { renderPostHtml, postPlainText, escapeHtml } = require("../utils/postContent");
const {
	SITE_URL,
	SITE_NAME,
	DEFAULT_IMAGE,
	PUBLIC_PAGES,
	HOME_FAQS,
	PRIVATE_PATHS,
} = require("../seo/seoData");

const xmlEscape = (value) =>
	String(value ?? "")
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;")
		.replace(/"/g, "&quot;")
		.replace(/'/g, "&apos;");

const dateOnly = (value) => {
	const d = value ? new Date(value) : null;
	return d && !isNaN(d.getTime()) ? d.toISOString().slice(0, 10) : null;
};

const iso = (value) => {
	const d = value ? new Date(value) : null;
	return d && !isNaN(d.getTime()) ? d.toISOString() : undefined;
};

const truncate = (text, max = 160) => {
	const clean = String(text || "").replace(/\s+/g, " ").trim();
	if (clean.length <= max) return clean;
	const cut = clean.slice(0, max - 1);
	const lastSpace = cut.lastIndexOf(" ");
	return (lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).replace(/[,;:.\s]+$/, "") + "…";
};

const dbReady = () => mongoose.connection.readyState === 1;

// On a cold start the first request can arrive before mongoose finishes
// connecting. Wait briefly so the sitemap and crawler pages include posts.
async function waitForDb(timeoutMs = 8000) {
	if (dbReady()) return true;
	const start = Date.now();
	while (Date.now() - start < timeoutMs) {
		await new Promise((r) => setTimeout(r, 150));
		if (dbReady()) return true;
	}
	return dbReady();
}

// GET /sitemap.xml
router.get("/sitemap.xml", async (req, res) => {
	let posts = [];
	let dbAvailable = false;
	try {
		if (await waitForDb()) {
			dbAvailable = true;
			posts = await Post.find({}).select("updatedAt createdAt").lean();
		}
	} catch (error) {
		console.error("sitemap: could not load posts", error.message);
	}

	const urls = PUBLIC_PAGES.map(
		(page) =>
			"  <url>\n    <loc>" +
			xmlEscape(SITE_URL + (page.path === "/" ? "/" : page.path)) +
			"</loc>\n    <changefreq>" +
			page.changefreq +
			"</changefreq>\n    <priority>" +
			page.priority +
			"</priority>\n  </url>"
	);

	posts
		.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
		.forEach((post) => {
			const lastmod = dateOnly(post.updatedAt || post.createdAt);
			urls.push(
				"  <url>\n    <loc>" +
					xmlEscape(SITE_URL + "/post/" + post._id) +
					"</loc>" +
					(lastmod ? "\n    <lastmod>" + lastmod + "</lastmod>" : "") +
					"\n    <changefreq>monthly</changefreq>\n    <priority>0.6</priority>\n  </url>"
			);
		});

	res.set("Content-Type", "application/xml; charset=utf-8");
	res.set(
		"Cache-Control",
		dbAvailable
			? "public, max-age=0, s-maxage=3600, stale-while-revalidate=86400"
			: "no-store"
	);
	res.send(
		'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
			urls.join("\n") +
			"\n</urlset>\n"
	);
});

// GET /robots.txt
router.get("/robots.txt", (req, res) => {
	const lines = [
		"User-agent: *",
		"Allow: /",
		...PRIVATE_PATHS.map((p) => "Disallow: " + p),
		"",
		"Sitemap: " + SITE_URL + "/sitemap.xml",
		"",
	];
	res.set("Content-Type", "text/plain; charset=utf-8");
	res.set("Cache-Control", "public, max-age=0, s-maxage=86400");
	res.send(lines.join("\n"));
});

const jsonLdScript = (data) =>
	'<script type="application/ld+json">' +
	JSON.stringify(data).replace(/</g, "\\u003c") +
	"</script>";

function page({ title, description, url, type = "website", robots = "index, follow", jsonLd = [], body, published, modified }) {
	return (
		'<!DOCTYPE html>\n<html lang="en">\n<head>\n' +
		'<meta charset="utf-8" />\n' +
		'<meta name="viewport" content="width=device-width, initial-scale=1" />\n' +
		"<title>" + escapeHtml(title) + "</title>\n" +
		'<meta name="description" content="' + escapeHtml(description) + '" />\n' +
		'<meta name="robots" content="' + robots + '" />\n' +
		'<link rel="canonical" href="' + escapeHtml(url) + '" />\n' +
		'<meta property="og:site_name" content="' + escapeHtml(SITE_NAME) + '" />\n' +
		'<meta property="og:title" content="' + escapeHtml(title) + '" />\n' +
		'<meta property="og:description" content="' + escapeHtml(description) + '" />\n' +
		'<meta property="og:type" content="' + type + '" />\n' +
		'<meta property="og:url" content="' + escapeHtml(url) + '" />\n' +
		'<meta property="og:image" content="' + DEFAULT_IMAGE + '" />\n' +
		(published ? '<meta property="article:published_time" content="' + published + '" />\n' : "") +
		(modified ? '<meta property="article:modified_time" content="' + modified + '" />\n' : "") +
		'<meta name="twitter:card" content="summary_large_image" />\n' +
		'<meta name="twitter:title" content="' + escapeHtml(title) + '" />\n' +
		'<meta name="twitter:description" content="' + escapeHtml(description) + '" />\n' +
		'<meta name="twitter:image" content="' + DEFAULT_IMAGE + '" />\n' +
		jsonLd.map(jsonLdScript).join("\n") +
		"\n</head>\n<body>\n" +
		body +
		'\n<p><a href="' + SITE_URL + '/">AI Application Assistant</a> · <a href="' + SITE_URL + '/posts">Blog</a> · <a href="' + SITE_URL + '/register">Create a free account</a></p>\n' +
		"</body>\n</html>\n"
	);
}

function homeJsonLd() {
	return {
		"@context": "https://schema.org",
		"@graph": [
			{ "@type": "Organization", "@id": SITE_URL + "/#organization", name: SITE_NAME, url: SITE_URL + "/", logo: DEFAULT_IMAGE },
			{ "@type": "WebSite", "@id": SITE_URL + "/#website", name: SITE_NAME, url: SITE_URL + "/", publisher: { "@id": SITE_URL + "/#organization" } },
			{
				"@type": "SoftwareApplication",
				"@id": SITE_URL + "/#software",
				name: SITE_NAME,
				url: SITE_URL + "/",
				applicationCategory: "BusinessApplication",
				operatingSystem: "Web",
				description:
					"AI tool that creates tailored cover letters and resumes, finds company contacts and drafts networking outreach emails, and generates professional headshots.",
				offers: { "@type": "Offer", price: "0", priceCurrency: "USD", description: "Free account available; paid plans unlock all tools." },
				publisher: { "@id": SITE_URL + "/#organization" },
			},
			{
				"@type": "FAQPage",
				"@id": SITE_URL + "/#faq",
				mainEntity: HOME_FAQS.map((item) => ({
					"@type": "Question",
					name: item.question,
					acceptedAnswer: { "@type": "Answer", text: item.answer },
				})),
			},
		],
	};
}

// Vercel keeps the original request path when rewriting, so crawler requests
// arrive here as /about, /post/:id, etc. Only crawler user agents are rewritten
// to this function for these paths (see vercel.json), so serve the snapshot.
router.get(["/", "/about", "/contact", "/posts", "/register", "/login", "/terms", "/privacy", "/cookies"], (req, res, next) => {
	const ua = String(req.headers["user-agent"] || "");
	if (req.path === "/" && !/facebookexternalhit|Facebot|Twitterbot|LinkedInBot|Slackbot|Discordbot|WhatsApp|TelegramBot|Pinterest|redditbot|SkypeUriPreview|Embedly|Iframely|vkShare|W3C_Validator/i.test(ua)) {
		return next();
	}
	req.query = Object.assign({}, req.query, { path: req.path });
	req.url = "/prerender?path=" + encodeURIComponent(req.path);
	return router.handle(req, res, next);
});
router.get("/post/:id", (req, res, next) => {
	req.query = Object.assign({}, req.query, { path: "/post/" + req.params.id });
	req.url = "/prerender?path=" + encodeURIComponent("/post/" + req.params.id);
	return router.handle(req, res, next);
});

// GET /api/seo/prerender?path=/post/:id
// Crawlable HTML snapshot of public pages, served only to social/link-preview
// crawlers via user-agent rewrites in vercel.json. Regular visitors get the app.
router.get("/prerender", async (req, res) => {
	let pathname = String(req.query.path || "/");
	if (!pathname.startsWith("/")) pathname = "/" + pathname;
	pathname = pathname.split("?")[0].replace(/\/+$/, "") || "/";

	res.set("Content-Type", "text/html; charset=utf-8");
	res.set("Cache-Control", "public, max-age=0, s-maxage=3600, stale-while-revalidate=86400");
	res.set("Vary", "User-Agent");

	const postMatch = /^\/post\/([a-f0-9]{24})$/i.exec(pathname);
	if (postMatch) {
		let post = null;
		try {
			if (await waitForDb()) post = await Post.findById(postMatch[1]).lean();
		} catch (error) {
			console.error("prerender: could not load post", error.message);
		}
		if (!post) {
			return res.status(404).send(
				page({
					title: "Article Not Found | " + SITE_NAME,
					description: "This article could not be found.",
					url: SITE_URL + pathname,
					robots: "noindex, follow",
					body: "<h1>Article not found</h1>",
				})
			);
		}
		const url = SITE_URL + "/post/" + post._id;
		const description = truncate(post.headline || postPlainText(post.content), 160);
		const published = iso(post.createdAt);
		const modified = iso(post.updatedAt || post.createdAt);
		const blogPosting = {
			"@context": "https://schema.org",
			"@type": "BlogPosting",
			"@id": url + "#article",
			mainEntityOfPage: { "@type": "WebPage", "@id": url },
			headline: truncate(post.title, 110),
			description,
			image: DEFAULT_IMAGE,
			datePublished: published,
			dateModified: modified,
			author: post.author ? { "@type": "Person", name: post.author } : { "@type": "Organization", name: SITE_NAME },
			publisher: { "@type": "Organization", name: SITE_NAME, logo: { "@type": "ImageObject", url: DEFAULT_IMAGE } },
		};
		const meta = [];
		if (post.author) meta.push("By " + escapeHtml(post.author));
		if (published) meta.push('Published <time datetime="' + published + '">' + published.slice(0, 10) + "</time>");
		if (modified && modified !== published) meta.push('Updated <time datetime="' + modified + '">' + modified.slice(0, 10) + "</time>");
		return res.send(
			page({
				title: post.title + " | " + SITE_NAME,
				description,
				url,
				type: "article",
				jsonLd: [blogPosting],
				published,
				modified,
				body:
					'<article>\n<p><a href="' + SITE_URL + '/posts">Blog</a></p>\n<h1>' +
					escapeHtml(post.title) +
					"</h1>\n" +
					(post.headline ? "<p>" + escapeHtml(post.headline) + "</p>\n" : "") +
					"<p>" + meta.join(" · ") + "</p>\n" +
					renderPostHtml(post.content) +
					"\n</article>",
			})
		);
	}

	const staticPage = PUBLIC_PAGES.find((p) => p.path === pathname);
	if (staticPage) {
		let body = "<h1>" + escapeHtml(staticPage.title.split(" | ")[0]) + "</h1>\n<p>" + escapeHtml(staticPage.description) + "</p>";
		if (pathname === "/posts" || pathname === "/") {
			try {
				if (await waitForDb()) {
					const posts = await Post.find({}).select("title headline createdAt").lean();
					posts.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
					if (posts.length) {
						body +=
							"\n<h2>From the blog</h2>\n<ul>" +
							posts
								.map(
									(p) =>
										'<li><a href="' + SITE_URL + "/post/" + p._id + '">' + escapeHtml(p.title) + "</a>" +
										(p.headline ? " – " + escapeHtml(p.headline) : "") +
										"</li>"
								)
								.join("") +
							"</ul>";
					}
				}
			} catch (error) {
				console.error("prerender: could not list posts", error.message);
			}
		}
		if (pathname === "/") {
			body +=
				"\n<h2>Common questions</h2>\n" +
				HOME_FAQS.map((f) => "<h3>" + escapeHtml(f.question) + "</h3>\n<p>" + escapeHtml(f.answer) + "</p>").join("\n");
		}
		return res.send(
			page({
				title: staticPage.title,
				description: staticPage.description,
				url: SITE_URL + (pathname === "/" ? "/" : pathname),
				jsonLd: pathname === "/" ? [homeJsonLd()] : [],
				body,
			})
		);
	}

	return res.status(404).send(
		page({
			title: "Page Not Found | " + SITE_NAME,
			description: "This page could not be found.",
			url: SITE_URL + pathname,
			robots: "noindex, follow",
			body: "<h1>Page not found</h1>",
		})
	);
});

module.exports = router;
