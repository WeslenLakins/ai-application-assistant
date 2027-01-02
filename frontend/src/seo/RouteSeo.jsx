import { useLocation, useMatch } from "react-router-dom";
import usePageMeta from "./pageMeta";
import {
	ROUTE_META,
	SITE_NAME,
	SITE_URL,
	DEFAULT_IMAGE,
	isNoindexPath,
	normalizePath,
} from "./seoConfig";
import { FAQS } from "../pages/Home";

function homeJsonLd() {
	return {
		"@context": "https://schema.org",
		"@graph": [
			{
				"@type": "Organization",
				"@id": SITE_URL + "/#organization",
				name: SITE_NAME,
				url: SITE_URL + "/",
				logo: DEFAULT_IMAGE,
			},
			{
				"@type": "WebSite",
				"@id": SITE_URL + "/#website",
				name: SITE_NAME,
				url: SITE_URL + "/",
				publisher: { "@id": SITE_URL + "/#organization" },
			},
			{
				"@type": "SoftwareApplication",
				"@id": SITE_URL + "/#software",
				name: SITE_NAME,
				url: SITE_URL + "/",
				applicationCategory: "BusinessApplication",
				operatingSystem: "Web",
				description:
					"AI tool that creates tailored cover letters and resumes, finds company contacts and drafts networking outreach emails, and generates professional headshots.",
				offers: {
					"@type": "Offer",
					price: "0",
					priceCurrency: "USD",
					description: "Free account available; paid plans unlock all tools.",
				},
				publisher: { "@id": SITE_URL + "/#organization" },
			},
			{
				"@type": "FAQPage",
				"@id": SITE_URL + "/#faq",
				mainEntity: FAQS.map((item) => ({
					"@type": "Question",
					name: item.question,
					acceptedAnswer: { "@type": "Answer", text: item.answer },
				})),
			},
		],
	};
}

// Applies default metadata for the current route. Blog posts set their own
// metadata once the post has loaded (see pages/Post.jsx).
function RouteSeo() {
	const location = useLocation();
	const pathname = normalizePath(location.pathname);
	const postMatch = useMatch("/post/:id");
	const meta = ROUTE_META[pathname];
	const noindex = isNoindexPath(pathname) || (!meta && !postMatch);

	let title;
	let description;
	if (meta) {
		title = meta.title;
		description = meta.description;
	} else if (postMatch) {
		title = "Blog | " + SITE_NAME;
		description = ROUTE_META["/posts"].description;
	} else if (noindex && isNoindexPath(pathname)) {
		title = SITE_NAME;
	} else {
		title = "Page Not Found | " + SITE_NAME;
	}

	usePageMeta(
		postMatch
			? {
					// Leave post pages to Post.jsx, but set sensible defaults while loading.
					title,
					description,
					path: pathname,
					type: "article",
			  }
			: {
					title,
					description,
					path: pathname,
					noindex,
					jsonLd: pathname === "/" ? homeJsonLd() : null,
			  }
	);

	return null;
}

export default RouteSeo;
