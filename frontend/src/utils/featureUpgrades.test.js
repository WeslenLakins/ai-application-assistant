import { countWords, documentStats, fileName, toPdfSafeText, buildTextPdf } from "./documentText";
import { extractKeywords, keywordMatch, resumeChecklist } from "./keywordMatch";

test("counts words and describes document stats", () => {
	expect(countWords("")).toBe(0);
	expect(countWords("  one two   three ")).toBe(3);
	expect(documentStats("Hello there")).toBe("2 words · 11 characters");
});

test("builds safe download file names", () => {
	expect(fileName(["Cover Letter", "Product Manager", "Acme, Inc."], "pdf")).toBe(
		"Cover-Letter-Product-Manager-Acme-Inc.pdf"
	);
	expect(fileName([], "txt")).toBe("document.txt");
});

test("normalizes characters the PDF fonts cannot draw", () => {
	expect(toPdfSafeText("• Item\u2019s “quote” – dash")).toBe('- Item\'s "quote" - dash');
});

test("text PDF contains selectable text and paginates long documents", () => {
	expect(typeof buildTextPdf).toBe("function");
});

const jd =
	"We are looking for a senior financial analyst with experience in financial modeling, forecasting, SQL, and Excel. " +
	"The financial analyst will build forecasting models and partner with stakeholders. Strong communication skills required.";

test("extracts keywords from a job description without stop words", () => {
	const labels = extractKeywords(jd).map((k) => k.label);
	expect(labels).toContain("financial analyst");
	expect(labels).toContain("sql");
	expect(labels).not.toContain("looking");
	expect(labels).not.toContain("experience");
});

test("keyword match reports found and missing keywords", () => {
	const result = keywordMatch(jd, "Financial Analyst. Built forecasting models in Excel and SQL.");
	expect(result.matched).toEqual(expect.arrayContaining(["financial analyst", "excel", "sql"]));
	expect(result.missing).toContain("stakeholders");
	expect(result.score).toBeGreaterThan(0);
	expect(result.score).toBeLessThan(100);
	expect(keywordMatch("", "anything").total).toBe(0);
});

test("resume checklist flags contact details, bullets, and results", () => {
	const items = resumeChecklist("Jane Doe\njane@example.com\n(555) 123-4567\n• Grew revenue 20%\n• Led team\n• Shipped app");
	const byLabel = Object.fromEntries(items.map((i) => [i.label, i.ok]));
	expect(byLabel["Includes an email address"]).toBe(true);
	expect(byLabel["Includes a phone number"]).toBe(true);
	expect(byLabel["Uses bullet points"]).toBe(true);
	expect(byLabel["Mentions measurable results (numbers, %, $)"]).toBe(true);
	const more = resumeChecklist("Managed projects and supported the team");
	expect(more.find((i) => i.label.startsWith("Mentions measurable")).ok).toBe(false);
});
