import React from "react";
import { Link } from "react-router-dom";
import {
	parsePostContent,
	parseInline,
	isSafeHref,
	isInternalHref,
} from "../utils/postContent";

function Inline({ text }) {
	return parseInline(text).map((token, i) => {
		if (token.type === "strong") {
			return <strong key={i}>{token.text}</strong>;
		}
		if (token.type === "link" && isSafeHref(token.href)) {
			if (isInternalHref(token.href)) {
				return (
					<Link key={i} to={token.href}>
						{token.text}
					</Link>
				);
			}
			return (
				<a key={i} href={token.href} target='_blank' rel='noopener noreferrer'>
					{token.text}
				</a>
			);
		}
		return <React.Fragment key={i}>{token.text}</React.Fragment>;
	});
}

// Renders blog post content with semantic headings, lists, quotes and links.
function PostContent({ content }) {
	const blocks = parsePostContent(content);
	return (
		<div className='post-content'>
			{blocks.map((block, i) => {
				switch (block.type) {
					case "h2":
						return (
							<h2 key={i}>
								<Inline text={block.text} />
							</h2>
						);
					case "h3":
						return (
							<h3 key={i}>
								<Inline text={block.text} />
							</h3>
						);
					case "ul":
					case "ol": {
						const List = block.type;
						return (
							<List key={i}>
								{block.items.map((item, j) => (
									<li key={j}>
										<Inline text={item} />
									</li>
								))}
							</List>
						);
					}
					case "quote":
						return (
							<blockquote key={i}>
								<p>
									<Inline text={block.text} />
								</p>
							</blockquote>
						);
					default:
						return (
							<p key={i}>
								<Inline text={block.text} />
							</p>
						);
				}
			})}
		</div>
	);
}

export default PostContent;
