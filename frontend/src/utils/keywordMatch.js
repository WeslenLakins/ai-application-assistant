// Client-side keyword comparison between a job description and a resume.
// This is a guide, not a score from any applicant tracking system.

const STOP_WORDS = new Set(
	(
		"a about above across after again against all also am an and any are as at be because been before being below between both but by can could did do does doing down during each either else even ever every few for from further had has have having he her here hers herself him himself his how however i if in into is it its itself just like may me might more most much must my myself no nor not of off on once only or other others our ours ourselves out over own per same shall she should so some such than that the their theirs them themselves then there these they this those through thus to too under until up upon us very was we were what when where whether which while who whom whose why will with within without would you your yours yourself yourselves " +
		"ability able across applicant applicants application apply based candidate candidates company companies day days description employee employees employer employment environment excellent experience experienced including include includes job jobs looking opportunity opportunities position preferred qualifications qualification required requirement requirements responsibilities responsibility role roles skills skill strong team teams work working works year years plus etc new well good great ideal join seeking seek help helps using use used knowledge understanding proven track record " +
		"you'll we're they're don't it's ll re ve"
	).split(/\s+/)
);

const normalize = (text) =>
	String(text || "")
		.toLowerCase()
		.replace(/[\u2018\u2019]/g, "'")
		.replace(/[^a-z0-9+#./'\s-]/g, " ")
		.replace(/\s+/g, " ");

function stem(word) {
	if (word.length > 4 && word.endsWith("ies")) return word.slice(0, -3) + "y";
	if (word.length > 4 && /(ses|xes|ches|shes)$/.test(word)) return word.replace(/es$/, "");
	if (word.length > 3 && word.endsWith("s") && !word.endsWith("ss")) return word.slice(0, -1);
	return word;
}

function tokenize(text) {
	return normalize(text)
		.split(" ")
		.map((w) => w.replace(/^[.'\-/]+|[.'\-/]+$/g, ""))
		.filter(Boolean);
}

const isKeyword = (word) =>
	word.length >= 3 && !STOP_WORDS.has(word) && !/^\d+$/.test(word) && !STOP_WORDS.has(stem(word));

// Extract up to maxKeywords keywords from the job description, ranked by how
// often they appear. Two-word phrases that repeat are kept together.
export function extractKeywords(jobDescription, maxKeywords = 25) {
	const words = tokenize(jobDescription);
	const counts = new Map();
	const display = new Map();
	const bump = (key, label, weight) => {
		counts.set(key, (counts.get(key) || 0) + weight);
		if (!display.has(key)) display.set(key, label);
	};

	words.forEach((word, i) => {
		if (!isKeyword(word)) return;
		bump(stem(word), word, 1);
		const next = words[i + 1];
		if (next && isKeyword(next)) {
			bump(stem(word) + " " + stem(next), word + " " + next, 1.5);
		}
	});

	const ranked = [...counts.entries()]
		.filter(([key, count]) => !key.includes(" ") || count >= 3)
		.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));

	// Drop single words that only appear inside a chosen phrase.
	const chosen = [];
	for (const [key] of ranked) {
		if (chosen.length >= maxKeywords) break;
		if (!key.includes(" ")) {
			const inPhrase = chosen.some((c) => c.includes(" ") && c.split(" ").includes(key));
			if (inPhrase) continue;
		}
		chosen.push(key);
	}
	return chosen.map((key) => ({ key, label: display.get(key) }));
}

function resumeIndex(resumeText) {
	const words = tokenize(resumeText);
	const singles = new Set(words.map(stem));
	const phrases = new Set();
	for (let i = 0; i < words.length - 1; i++) {
		phrases.add(stem(words[i]) + " " + stem(words[i + 1]));
	}
	return { singles, phrases };
}

// Compare a resume with a job description.
// Returns { score, matched: [labels], missing: [labels], total }.
export function keywordMatch(jobDescription, resumeText) {
	const keywords = extractKeywords(jobDescription);
	const { singles, phrases } = resumeIndex(resumeText);
	const matched = [];
	const missing = [];
	keywords.forEach(({ key, label }) => {
		const found = key.includes(" ")
			? phrases.has(key) || key.split(" ").every((part) => singles.has(part))
			: singles.has(key);
		(found ? matched : missing).push(label);
	});
	const total = keywords.length;
	return {
		total,
		matched,
		missing,
		score: total ? Math.round((matched.length / total) * 100) : 0,
	};
}

// Simple resume checklist items that do not need an AI call.
export function resumeChecklist(resumeText) {
	const text = String(resumeText || "");
	const words = countWordsLocal(text);
	const bullets = (text.match(/^\s*(?:[•\-*▪●]|\d+[.)])\s+/gm) || []).length;
	const hasEmail = /[^\s@]+@[^\s@]+\.[^\s@]+/.test(text);
	const hasPhone = /(?:\+?\d[\d\s().-]{7,}\d)/.test(text);
	// Ignore phone numbers and emails, which contain digits but are not results.
	const withoutContact = text
		.replace(/[^\s@]+@[^\s@]+\.[^\s@]+/g, " ")
		.replace(/[+]?[(]?\d[\d\s().-]{7,}\d[)]?/g, " ");
	const quantified = (withoutContact.match(/\d/g) || []).length;
	const headings = ["experience", "education", "skills"].filter((h) =>
		new RegExp("^\\s*" + h + "\\b|\\b" + h + "\\s*$", "im").test(text) ||
		new RegExp(h, "i").test(text)
	);
	return [
		{ label: "Includes an email address", ok: hasEmail },
		{ label: "Includes a phone number", ok: hasPhone },
		{ label: "Uses bullet points", ok: bullets >= 3, detail: bullets + (bullets === 1 ? " bullet" : " bullets") },
		{ label: "Mentions measurable results (numbers, %, $)", ok: quantified >= 2 },
		{ label: "Has Experience, Education, and Skills sections", ok: headings.length === 3 },
		{
			label: "Length is reasonable (about 300 to 1,000 words)",
			ok: words >= 300 && words <= 1000,
			detail: words + " words",
		},
	];
}

function countWordsLocal(text) {
	const trimmed = String(text || "").trim();
	return trimmed ? trimmed.split(/\s+/).length : 0;
}
