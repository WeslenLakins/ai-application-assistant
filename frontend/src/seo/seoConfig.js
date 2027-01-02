// Central SEO metadata for public routes.
export const SITE_URL = "https://www.aiapplicationassistant.com";
export const SITE_NAME = "AI Application Assistant";
export const DEFAULT_IMAGE = SITE_URL + "/logo512.png";
export const DEFAULT_TITLE =
	"AI Application Assistant | Tailored Cover Letters, Resumes & Job Search Tools";
export const DEFAULT_DESCRIPTION =
	"Create tailored cover letters and ATS-friendly resumes, find company contacts with personalized outreach drafts, and generate professional headshots with AI.";

export const ROUTE_META = {
	"/": {
		title: DEFAULT_TITLE,
		description: DEFAULT_DESCRIPTION,
	},
	"/about": {
		title: "About AI Application Assistant | AI Career Toolkit",
		description:
			"Learn how AI Application Assistant helps job seekers create tailored cover letters and resumes, network with company contacts, and generate professional headshots.",
	},
	"/contact": {
		title: "Contact Us | AI Application Assistant",
		description:
			"Questions about AI Application Assistant? Get in touch with our team for help with your account, subscriptions, or the cover letter, resume, networking, and headshot tools.",
	},
	"/posts": {
		title: "Career & Job Search Blog | AI Application Assistant",
		description:
			"Practical guides on writing cover letters, building ATS-friendly resumes, networking, following up on applications, and using AI in your job search.",
	},
	"/register": {
		title: "Create a Free Account | AI Application Assistant",
		description:
			"Sign up free for AI Application Assistant. No credit card required. Start creating tailored cover letters and explore resume, networking, and headshot tools.",
	},
	"/login": {
		title: "Log In | AI Application Assistant",
		description:
			"Log in to AI Application Assistant to access your cover letters, resumes, networking contacts, outreach drafts, and headshots.",
	},
	"/terms": {
		title: "Terms and Conditions | AI Application Assistant",
		description:
			"Read the Terms and Conditions for using AI Application Assistant.",
	},
	"/privacy": {
		title: "Privacy Policy | AI Application Assistant",
		description:
			"Read how AI Application Assistant collects, uses, and protects your personal information.",
	},
	"/cookies": {
		title: "Cookie Policy | AI Application Assistant",
		description:
			"Learn how AI Application Assistant uses cookies and similar technologies.",
	},
};

// Routes that should not be indexed (private app areas and account pages).
const NOINDEX_PREFIXES = [
	"/dashboard",
	"/jobs",
	"/job/",
	"/new-job",
	"/resumes",
	"/resume/",
	"/resume-dashboard",
	"/new-resume",
	"/scratch-resume",
	"/new-scratch-resume",
	"/networking-pro",
	"/headshot",
	"/new-headshot",
	"/profile",
	"/subscription",
	"/new-post",
	"/edit/",
];

export function isNoindexPath(pathname) {
	return NOINDEX_PREFIXES.some(
		(prefix) => pathname === prefix || pathname.startsWith(prefix)
	);
}

export function normalizePath(pathname) {
	if (!pathname || pathname === "/") return "/";
	return pathname.replace(/\/+$/, "") || "/";
}

export function absoluteUrl(pathname) {
	const path = normalizePath(pathname);
	return path === "/" ? SITE_URL + "/" : SITE_URL + path;
}

export function truncate(text, max = 160) {
	if (!text) return "";
	const clean = String(text).replace(/\s+/g, " ").trim();
	if (clean.length <= max) return clean;
	const cut = clean.slice(0, max - 1);
	const lastSpace = cut.lastIndexOf(" ");
	return (lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).replace(/[,;:.\s]+$/, "") + "…";
}
