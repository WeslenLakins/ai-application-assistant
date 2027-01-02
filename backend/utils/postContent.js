// Server-side mirror of frontend/src/utils/postContent.js, used to render
// crawlable HTML for blog posts. Keep the two in sync.

const BULLET = /^\s*[-*]\s+(.*)$/;
const NUMBERED = /^\s*\d+[.)]\s+(.*)$/;
const QUOTE = /^\s*>\s?(.*)$/;

function isMarkdown(content) {
	return (
		typeof content === "string" &&
		(/^\s{0,3}#{2,3}\s+/m.test(content) ||
			/^\s*[-*]\s+/m.test(content) ||
			/^\s*\d+[.)]\s+/m.test(content) ||
			/\[[^\]]+\]\([^)\s]+\)/.test(content))
	);
}

function isLegacyHeading(line) {
	const text = line.trim();
	if (!text || text.length > 90) return false;
	if (/[.!,;:]$/.test(text)) return false;
	if (/https?:\/\/|www\./i.test(text)) return false;
	const words = text.split(/\s+/);
	if (words.length > 12) return false;
	return /^[A-Z0-9"'“]/.test(text);
}

function parsePostContent(content) {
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

function escapeHtml(value) {
	return String(value ?? "")
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;")
		.replace(/"/g, "&quot;")
		.replace(/'/g, "&#39;");
}

function isSafeHref(href) {
	return (
		typeof href === "string" &&
		(/^\/(?!\/)/.test(href) || /^https?:\/\//i.test(href) || /^mailto:/i.test(href))
	);
}

function renderInline(text) {
	const pattern = /\*\*([^*]+)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g;
	let html = "";
	let last = 0;
	let match;
	while ((match = pattern.exec(text)) !== null) {
		html += escapeHtml(text.slice(last, match.index));
		if (match[1] !== undefined) {
			html += "<strong>" + escapeHtml(match[1]) + "</strong>";
		} else if (isSafeHref(match[3])) {
			const external = /^https?:\/\//i.test(match[3]);
			html +=
				'<a href="' +
				escapeHtml(match[3]) +
				'"' +
				(external ? ' rel="noopener noreferrer"' : "") +
				">" +
				escapeHtml(match[2]) +
				"</a>";
		} else {
			html += escapeHtml(match[2]);
		}
		last = pattern.lastIndex;
	}
	html += escapeHtml(text.slice(last));
	return html;
}

function renderPostHtml(content) {
	return parsePostContent(content)
		.map((block) => {
			switch (block.type) {
				case "h2":
					return "<h2>" + renderInline(block.text) + "</h2>";
				case "h3":
					return "<h3>" + renderInline(block.text) + "</h3>";
				case "ul":
				case "ol":
					return (
						"<" + block.type + ">" +
						block.items.map((item) => "<li>" + renderInline(item) + "</li>").join("") +
						"</" + block.type + ">"
					);
				case "quote":
					return "<blockquote><p>" + renderInline(block.text) + "</p></blockquote>";
				default:
					return "<p>" + renderInline(block.text) + "</p>";
			}
		})
		.join("\n");
}

function postPlainText(content) {
	return parsePostContent(content)
		.map((block) => (block.items ? block.items.join(" ") : block.text))
		.join(" ")
		.replace(/\*\*([^*]+)\*\*/g, "$1")
		.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, "$1")
		.replace(/\s+/g, " ")
		.trim();
}

module.exports = { parsePostContent, renderPostHtml, postPlainText, escapeHtml };
