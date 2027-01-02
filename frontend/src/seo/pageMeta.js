import { useEffect } from "react";
import {
	DEFAULT_DESCRIPTION,
	DEFAULT_IMAGE,
	DEFAULT_TITLE,
	SITE_NAME,
	absoluteUrl,
} from "./seoConfig";

function upsertMeta(attr, key, content) {
	let el = document.head.querySelector(`meta[${attr}="${key}"]`);
	if (!content) {
		return;
	}
	if (!el) {
		el = document.createElement("meta");
		el.setAttribute(attr, key);
		document.head.appendChild(el);
	}
	el.setAttribute("content", content);
}

function upsertCanonical(href) {
	let link = document.head.querySelector('link[rel="canonical"]');
	if (!link) {
		link = document.createElement("link");
		link.setAttribute("rel", "canonical");
		document.head.appendChild(link);
	}
	link.setAttribute("href", href);
}

const JSON_LD_ID = "page-jsonld";

function setJsonLd(data) {
	let script = document.getElementById(JSON_LD_ID);
	if (!data) {
		if (script) script.remove();
		return;
	}
	if (!script) {
		script = document.createElement("script");
		script.type = "application/ld+json";
		script.id = JSON_LD_ID;
		document.head.appendChild(script);
	}
	// Escape "<" so post content can never close the script tag.
	script.textContent = JSON.stringify(data).replace(/</g, "\\u003c");
}

/**
 * Sets document title, meta description, canonical URL, Open Graph and
 * Twitter tags, robots directives, and optional JSON-LD structured data.
 * Zero dependencies.
 */
export default function usePageMeta({
	title,
	description,
	path,
	type = "website",
	image = DEFAULT_IMAGE,
	noindex = false,
	canonical = true,
	jsonLd = null,
	article = null,
} = {}) {
	const jsonLdString = jsonLd ? JSON.stringify(jsonLd) : "";
	const articleString = article ? JSON.stringify(article) : "";

	useEffect(() => {
		const pageTitle = title || DEFAULT_TITLE;
		const pageDescription = description || DEFAULT_DESCRIPTION;
		const url = absoluteUrl(path ?? window.location.pathname);

		document.title = pageTitle;
		upsertMeta("name", "description", pageDescription);
		upsertMeta("name", "robots", noindex ? "noindex, follow" : "index, follow");

		upsertMeta("property", "og:site_name", SITE_NAME);
		upsertMeta("property", "og:title", pageTitle);
		upsertMeta("property", "og:description", pageDescription);
		upsertMeta("property", "og:type", type);
		upsertMeta("property", "og:image", image);
		upsertMeta("property", "og:url", url);

		upsertMeta("name", "twitter:card", "summary_large_image");
		upsertMeta("name", "twitter:title", pageTitle);
		upsertMeta("name", "twitter:description", pageDescription);
		upsertMeta("name", "twitter:image", image);

		if (canonical) {
			upsertCanonical(url);
		}

		const existingPublished = document.head.querySelector(
			'meta[property="article:published_time"]'
		);
		const existingModified = document.head.querySelector(
			'meta[property="article:modified_time"]'
		);
		if (article) {
			if (article.publishedTime)
				upsertMeta("property", "article:published_time", article.publishedTime);
			if (article.modifiedTime)
				upsertMeta("property", "article:modified_time", article.modifiedTime);
		} else {
			if (existingPublished) existingPublished.remove();
			if (existingModified) existingModified.remove();
		}

		setJsonLd(jsonLd);
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [title, description, path, type, image, noindex, canonical, jsonLdString, articleString]);
}
