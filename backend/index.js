// Bring in express to create the server, colors to color the console, dotenv to use the .env file, errorHandler to handle errors, & connectDB to connect to the database.
const express = require("express");
require("dotenv").config();
require("colors");
const { errorHandler } = require("./middleware/errorMiddleware");
const connectDB = require("./config/db");
const cors = require("cors");
const FormData = require("form-data");

let fetch;

import("node-fetch")
	.then((module) => {
		fetch = module.default;
		// You can now use fetch as usual, perhaps inside another function or following logic
	})
	.catch((err) => console.error("Failed to load node-fetch", err));

// Connect to database
connectDB();

// Initialize express
const app = express();
// Trust the hosting proxy so req.ip reflects the real client IP (used for rate limiting).
app.set("trust proxy", 1);
app.use("/api/subscription", require("./routes/webhookRoutes"));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Routes
// (The API welcome message for "/" is registered after the SEO routes.)

app.use("/api/users", require("./routes/userRoutes"));
app.use("/api/jobs", require("./routes/jobRoutes"));
app.use("/api/subscription", require("./routes/subscriptionRoutes"));
app.use("/api/posts", require("./routes/postRoutes"));
app.use("/api/domain-search", require("./routes/domainSearchRoutes"));
app.use("/api/outreach", require("./routes/outreachRoutes"));
app.use("/api/resumes", require("./routes/resumeRoutes"));
app.use("/api/scratch-resumes", require("./routes/scratchResumeRoutes"));
app.use("/api/leap-ai", require("./routes/leapAiRoutes"));

// SEO endpoints: /sitemap.xml and /robots.txt (rewritten here by vercel.json)
// and /api/seo/prerender for link-preview crawlers.
const seoRoutes = require("./routes/seoRoutes");
// vercel.json rewrites /sitemap.xml, /robots.txt and crawler page requests to
// /api?__seo=..., because a rewrite straight to /api/seo/... is not routed to this function.
app.use((req, res, next) => {
	if (req.path === "/api" && req.query && req.query.__seo) {
		const target = {
			sitemap: "/sitemap.xml",
			robots: "/robots.txt",
			prerender: "/prerender",
		}[req.query.__seo];
		if (target) {
			const qs = req.url.includes("?") ? req.url.slice(req.url.indexOf("?") + 1) : "";
			req.url = target + (qs ? "?" + qs : "");
		}
	}
	next();
});
app.use(seoRoutes);
app.use("/api/seo", seoRoutes);
app.get("/", (req, res) => {
	res.status(200).json({ message: "Welcome to the Support Desk API." });
});

// Error Handler
app.use(errorHandler);

module.exports = app;
