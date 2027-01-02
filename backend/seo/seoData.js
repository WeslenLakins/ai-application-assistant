const SITE_URL = "https://www.aiapplicationassistant.com";
const SITE_NAME = "AI Application Assistant";
const DEFAULT_IMAGE = SITE_URL + "/logo512.png";

// Keep in sync with frontend/src/seo/seoConfig.js.
const PUBLIC_PAGES = [
	{
		path: "/",
		title: "AI Application Assistant | Tailored Cover Letters, Resumes & Job Search Tools",
		description:
			"Create tailored cover letters and ATS-friendly resumes, find company contacts with personalized outreach drafts, and generate professional headshots with AI.",
		changefreq: "weekly",
		priority: "1.0",
	},
	{
		path: "/about",
		title: "About AI Application Assistant | AI Career Toolkit",
		description:
			"Learn how AI Application Assistant helps job seekers create tailored cover letters and resumes, network with company contacts, and generate professional headshots.",
		changefreq: "monthly",
		priority: "0.7",
	},
	{
		path: "/posts",
		title: "Career & Job Search Blog | AI Application Assistant",
		description:
			"Practical guides on writing cover letters, building ATS-friendly resumes, networking, following up on applications, and using AI in your job search.",
		changefreq: "weekly",
		priority: "0.8",
	},
	{
		path: "/register",
		title: "Create a Free Account | AI Application Assistant",
		description:
			"Sign up free for AI Application Assistant. No credit card required. Start creating tailored cover letters and explore resume, networking, and headshot tools.",
		changefreq: "monthly",
		priority: "0.8",
	},
	{
		path: "/contact",
		title: "Contact Us | AI Application Assistant",
		description:
			"Questions about AI Application Assistant? Get in touch with our team for help with your account, subscriptions, or the cover letter, resume, networking, and headshot tools.",
		changefreq: "yearly",
		priority: "0.5",
	},
	{
		path: "/login",
		title: "Log In | AI Application Assistant",
		description:
			"Log in to AI Application Assistant to access your cover letters, resumes, networking contacts, outreach drafts, and headshots.",
		changefreq: "yearly",
		priority: "0.3",
	},
	{
		path: "/terms",
		title: "Terms and Conditions | AI Application Assistant",
		description: "Read the Terms and Conditions for using AI Application Assistant.",
		changefreq: "yearly",
		priority: "0.2",
	},
	{
		path: "/privacy",
		title: "Privacy Policy | AI Application Assistant",
		description:
			"Read how AI Application Assistant collects, uses, and protects your personal information.",
		changefreq: "yearly",
		priority: "0.2",
	},
	{
		path: "/cookies",
		title: "Cookie Policy | AI Application Assistant",
		description: "Learn how AI Application Assistant uses cookies and similar technologies.",
		changefreq: "yearly",
		priority: "0.2",
	},
];

const HOME_FAQS = [
	{
		question: "Can I try AI Application Assistant for free?",
		answer:
			"Yes. Creating an account is free and requires no credit card. You can try cover letter generation right away, and paid plans also include a free trial option.",
	},
	{
		question: "What is included in a paid subscription?",
		answer:
			"Paid plans unlock unlimited tailored cover letters, resume revision and building tools, networking contact search with AI outreach email drafts, and AI headshot generation.",
	},
	{
		question: "Does the networking tool send emails on my behalf?",
		answer:
			"No. It helps you find relevant contacts at a company and drafts personalized outreach emails so you can review, customize, and send them yourself from your own inbox.",
	},
	{
		question: "How does AI headshot generation work?",
		answer:
			"Upload clear photos of yourself from the headshots page, pick your style preferences, and the app generates a set of professional headshots saved permanently to your account.",
	},
	{
		question: "Can I cancel my subscription at any time?",
		answer:
			"Yes. You can cancel in one click from your Subscription page. Your access continues through the end of your current billing period.",
	},
];

const PRIVATE_PATHS = [
	"/dashboard",
	"/jobs",
	"/job/",
	"/new-job",
	"/resumes",
	"/resume/",
	"/resume-dashboard",
	"/new-resume",
	"/scratch-resumes",
	"/scratch-resume/",
	"/scratch-resume-dashboard",
	"/new-scratch-resume",
	"/networking-pro",
	"/headshots",
	"/headshot/",
	"/new-headshot",
	"/profile",
	"/subscription",
	"/new-post",
	"/edit/",
	"/api/",
];

module.exports = {
	SITE_URL,
	SITE_NAME,
	DEFAULT_IMAGE,
	PUBLIC_PAGES,
	HOME_FAQS,
	PRIVATE_PATHS,
};
