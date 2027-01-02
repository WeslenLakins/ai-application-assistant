
// Word and character counts for generated documents.
export function countWords(text) {
	const trimmed = (text || "").trim();
	return trimmed ? trimmed.split(/\s+/).length : 0;
}

export function countCharacters(text) {
	return (text || "").length;
}

export function documentStats(text) {
	const words = countWords(text);
	const chars = countCharacters(text);
	return (
		words.toLocaleString("en-US") +
		(words === 1 ? " word" : " words") +
		" · " +
		chars.toLocaleString("en-US") +
		(chars === 1 ? " character" : " characters")
	);
}

// Build a safe file name from parts, e.g. "Cover-Letter-Product-Manager-Acme.pdf".
export function fileName(parts, extension) {
	const base = parts
		.filter(Boolean)
		.join(" ")
		.normalize("NFKD")
		.replace(/[^\w\s-]/g, "")
		.trim()
		.replace(/[\s_]+/g, "-")
		.slice(0, 80);
	return (base || "document") + "." + extension;
}

function triggerDownload(blob, name) {
	const url = URL.createObjectURL(blob);
	const link = document.createElement("a");
	link.href = url;
	link.download = name;
	document.body.appendChild(link);
	link.click();
	document.body.removeChild(link);
	setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadTextFile(name, text) {
	triggerDownload(new Blob([text || ""], { type: "text/plain;charset=utf-8" }), name);
}

// jsPDF's built-in fonts only support WinAnsi characters. Replace common
// typographic characters and drop anything else the font cannot draw.
const CHAR_MAP = {
	"\u2022": "-",
	"\u25CF": "-",
	"\u25AA": "-",
	"\u2023": "-",
	"\u00B7": "-",
	"\u2013": "-",
	"\u2014": "-",
	"\u2018": "'",
	"\u2019": "'",
	"\u201C": '"',
	"\u201D": '"',
	"\u2026": "...",
	"\u00A0": " ",
	"\u200B": "",
	"\t": "    ",
};

export function toPdfSafeText(text) {
	return String(text || "")
		.replace(/\r\n?/g, "\n")
		.split("")
		.map((ch) => {
			if (Object.prototype.hasOwnProperty.call(CHAR_MAP, ch)) return CHAR_MAP[ch];
			const code = ch.charCodeAt(0);
			if (ch === "\n") return ch;
			if (code >= 32 && code <= 126) return ch;
			if (code >= 160 && code <= 255) return ch;
			return "";
		})
		.join("");
}

// Create a real text PDF (selectable, searchable, readable by applicant
// tracking systems), unlike a screenshot-based export.
export function buildTextPdf(text, options = {}) {
	const { font = "times", fontSize = 11, margin = 72 } = options;
	// Loaded on demand so the PDF library is only needed when exporting.
	const { jsPDF } = require("jspdf");
	const doc = new jsPDF({ unit: "pt", format: "letter", orientation: "portrait" });
	doc.setFont(font, "normal");
	doc.setFontSize(fontSize);
	const pageWidth = doc.internal.pageSize.getWidth();
	const pageHeight = doc.internal.pageSize.getHeight();
	const maxWidth = pageWidth - margin * 2;
	const lineHeight = fontSize * 1.4;
	const lines = toPdfSafeText(text).split("\n");
	let y = margin;
	lines.forEach((rawLine) => {
		const line = rawLine.replace(/\s+$/, "");
		if (!line.trim()) {
			y += lineHeight * 0.6;
			return;
		}
		const wrapped = doc.splitTextToSize(line, maxWidth);
		wrapped.forEach((part) => {
			if (y > pageHeight - margin) {
				doc.addPage();
				y = margin;
			}
			doc.text(part, margin, y);
			y += lineHeight;
		});
	});
	return doc;
}

export function downloadTextPdf(name, text, options) {
	buildTextPdf(text, options).save(name);
}

// Copy text to the clipboard, with a fallback for older browsers.
export async function copyText(text) {
	if (navigator.clipboard && window.isSecureContext) {
		await navigator.clipboard.writeText(text || "");
		return;
	}
	const area = document.createElement("textarea");
	area.value = text || "";
	area.setAttribute("readonly", "");
	area.style.position = "fixed";
	area.style.opacity = "0";
	document.body.appendChild(area);
	area.select();
	const ok = document.execCommand("copy");
	document.body.removeChild(area);
	if (!ok) throw new Error("Copy failed");
}
