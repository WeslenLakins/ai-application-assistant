import {
	parsePostContent,
	parseInline,
	isLegacyHeading,
	readingTimeMinutes,
	postPlainText,
} from "./postContent";

describe("parsePostContent", () => {
	test("renders legacy plain-text headings as h2 and lines as paragraphs", () => {
		const blocks = parsePostContent(
			"Intro paragraph here.\n\nSetting Clear Boundaries\nOne of the most effective strategies."
		);
		expect(blocks).toEqual([
			{ type: "p", text: "Intro paragraph here." },
			{ type: "h2", text: "Setting Clear Boundaries" },
			{ type: "p", text: "One of the most effective strategies." },
		]);
	});

	test("does not treat sentences as legacy headings", () => {
		expect(isLegacyHeading("This is a sentence.")).toBe(false);
		expect(isLegacyHeading("Visit www.aiapplicationassistant.com")).toBe(false);
		expect(isLegacyHeading("What is an ATS?")).toBe(true);
	});

	test("parses markdown headings, lists, quotes, and ordered lists", () => {
		const md = [
			"Intro text.",
			"",
			"## Section",
			"",
			"### Sub",
			"",
			"- one",
			"- two",
			"",
			"1. first",
			"2. second",
			"",
			"> quoted",
		].join("\n");
		expect(parsePostContent(md)).toEqual([
			{ type: "p", text: "Intro text." },
			{ type: "h2", text: "Section" },
			{ type: "h3", text: "Sub" },
			{ type: "ul", items: ["one", "two"] },
			{ type: "ol", items: ["first", "second"] },
			{ type: "quote", text: "quoted" },
		]);
	});

	test("parses inline bold and links", () => {
		expect(parseInline("See **this** and [sign up](/register).")).toEqual([
			{ type: "text", text: "See " },
			{ type: "strong", text: "this" },
			{ type: "text", text: " and " },
			{ type: "link", text: "sign up", href: "/register" },
			{ type: "text", text: "." },
		]);
	});

	test("estimates reading time and strips markdown for plain text", () => {
		expect(readingTimeMinutes("short post")).toBe(1);
		expect(postPlainText("## Title\n\nRead [more](/posts) **now**")).toBe(
			"Title Read more now"
		);
	});
});
