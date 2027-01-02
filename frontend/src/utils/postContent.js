// Parses blog post content into blocks.
//
// Supports a light Markdown subset used by newer posts:
//   ## Heading / ### Heading, "- " bullet lists, "1. " numbered lists,
//   "> " quotes, **bold**, and [label](/path) or [label](https://...) links.
// Older posts are plain text where each non-empty line is a paragraph and
// section headings are short standalone lines; those lines are detected and
// rendered as <h2> so existing posts get a proper heading structure too.

const BULLET = /^\s*[-*]\s+(.*)$/;
const NUMBERED = /^\s*\d+[.)]\s+(.*)$/;
const QUOTE = /^\s*>\s?(.*)$/;

export function isMarkdown(content) {
	return (
		typeof content === "string" &&
		(/^\s{0,3}#{2,3}\s+/m.test(content) ||
			/^\s*[-*]\s+/m.test(content) ||
			/^\s*\d+[.)]\s+/m.test(content) ||
			/\[[^\]]+\]\([^)\s]+\)/.test(content))
	);
}

export function isLegacyHeading(line) {
	const text = line.trim();
	if (!text || text.length > 90) return false;
	if (/[.!,;:]$/.test(text)) return false;
	if (/https?:\/\/|www\./i.test(text)) return false;
	const words = text.split(/\s+/);
	if (words.length > 12) return false;
	// Headings start with a capital letter, number, or quote.
	return /^[A-Z0-9"'“]/.test(text);
}

export function parsePostContent(content) {
	if (typeof content !== "string" || !content.trim()) return [];
	const markdown = isMarkdown(content);
	const blocks = [];

	if (!markdown) {
		for (const raw of content.split(/\r?\n/)) {
			const line = raw.trim();
			if (!line) continue;
			blocks.push({ type: isLegacyHeading(line) ? "h2" : "p", text: line });
		}
		return blocks;
	}

	const lines = content.replace(/\r\n/g, "\n").split("\n");
	let paragraph = [];
	const flushParagraph = () => {
		if (paragraph.length) {
			blocks.push({ type: "p", text: paragraph.join(" ") });
			paragraph = [];
		}
	};

	for (let i = 0; i < lines.length; i++) {
		const line = lines[i];
		const trimmed = line.trim();
		if (!trimmed) {
			flushParagraph();
			continue;
		}
		const heading = /^\s{0,3}(#{2,3})\s+(.*)$/.exec(line);
		if (heading) {
			flushParagraph();
			blocks.push({
				type: heading[1].length === 2 ? "h2" : "h3",
				text: heading[2].trim(),
			});
			continue;
		}
		if (/^\s{0,3}#\s+/.test(line)) {
			// A single "#" would duplicate the page h1; render as h2.
			flushParagraph();
			blocks.push({ type: "h2", text: trimmed.replace(/^#\s+/, "") });
			continue;
		}
		if (BULLET.test(line) || NUMBERED.test(line)) {
			flushParagraph();
			const ordered = !BULLET.test(line);
			const pattern = ordered ? NUMBERED : BULLET;
			const items = [];
			while (i < lines.length && pattern.test(lines[i])) {
				items.push(pattern.exec(lines[i])[1].trim());
				i++;
			}
			i--;
			blocks.push({ type: ordered ? "ol" : "ul", items });
			continue;
		}
		if (QUOTE.test(line)) {
			flushParagraph();
			const parts = [];
			while (i < lines.length && QUOTE.test(lines[i])) {
				const part = QUOTE.exec(lines[i])[1].trim();
				if (part) parts.push(part);
				i++;
			}
			i--;
			blocks.push({ type: "quote", text: parts.join(" ") });
			continue;
		}
		paragraph.push(trimmed);
	}
	flushParagraph();
	return blocks;
}

// Splits inline text into tokens: { type: "text" | "strong" | "link", ... }.
export function parseInline(text) {
	const tokens = [];
	const pattern = /\*\*([^*]+)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g;
	let last = 0;
	let match;
	while ((match = pattern.exec(text)) !== null) {
		if (match.index > last) {
			tokens.push({ type: "text", text: text.slice(last, match.index) });
		}
		if (match[1] !== undefined) {
			tokens.push({ type: "strong", text: match[1] });
		} else {
			tokens.push({ type: "link", text: match[2], href: match[3] });
		}
		last = pattern.lastIndex;
	}
	if (last < text.length) tokens.push({ type: "text", text: text.slice(last) });
	return tokens;
}

export function isSafeHref(href) {
	return (
		typeof href === "string" &&
		(/^\/(?!\/)/.test(href) || /^https?:\/\//i.test(href) || /^mailto:/i.test(href))
	);
}

export function isInternalHref(href) {
	return typeof href === "string" && /^\/(?!\/)/.test(href);
}

// Plain text of a post (Markdown markers removed), for word counts and snippets.
export function postPlainText(content) {
	return parsePostContent(content)
		.map((block) => (block.items ? block.items.join(" ") : block.text))
		.join(" ")
		.replace(/\*\*([^*]+)\*\*/g, "$1")
		.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, "$1")
		.replace(/\s+/g, " ")
		.trim();
}

export function readingTimeMinutes(content) {
	const words = postPlainText(content).split(/\s+/).filter(Boolean).length;
	return Math.max(1, Math.round(words / 220));
}
