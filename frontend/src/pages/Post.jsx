import React, { useEffect, useMemo, useState } from "react";
import axios from "axios";
import { getPost } from "../features/posts/postSlice";
import { useDispatch, useSelector } from "react-redux";
import { useParams, useNavigate, Link } from "react-router-dom";
import { FaArrowRight } from "react-icons/fa";
import Spinner from "../components/Spinner";
import BackButton from "../components/BackButton";
import PostContent from "../components/PostContent";
import usePageMeta from "../seo/pageMeta";
import { SITE_NAME, SITE_URL, DEFAULT_IMAGE, truncate } from "../seo/seoConfig";
import { postPlainText, readingTimeMinutes } from "../utils/postContent";

const formatDate = (date) => {
	if (!date) return "";
	const parsed = new Date(date);
	return isNaN(parsed.getTime())
		? ""
		: parsed.toLocaleDateString("en-US", {
				year: "numeric",
				month: "long",
				day: "numeric",
		  });
};

const toIso = (date) => {
	if (!date) return undefined;
	const parsed = new Date(date);
	return isNaN(parsed.getTime()) ? undefined : parsed.toISOString();
};

function Post() {
	const { id } = useParams();
	const dispatch = useDispatch();
	const navigate = useNavigate();

	const { post, isLoading, isError, message } = useSelector(
		(state) => state.post
	);
	const { user } = useSelector((state) => state.auth);
	const [allPosts, setAllPosts] = useState([]);

	useEffect(() => {
		dispatch(getPost(id));
	}, [dispatch, id]);

	useEffect(() => {
		let active = true;
		axios
			.get("/api/posts/")
			.then((res) => {
				if (active && Array.isArray(res.data)) setAllPosts(res.data);
			})
			.catch(() => {});
		return () => {
			active = false;
		};
	}, []);

	const loaded =
		!isLoading &&
		!isError &&
		post &&
		post._id === id &&
		typeof post.content === "string";

	const related = useMemo(() => {
		if (!loaded) return [];
		return allPosts
			.filter((p) => p && p._id && p._id !== id)
			.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
			.slice(0, 3);
	}, [allPosts, id, loaded]);

	const description = loaded
		? truncate(post.headline || postPlainText(post.content), 160)
		: undefined;
	const postUrl = SITE_URL + "/post/" + id;

	const jsonLd = useMemo(() => {
		if (!loaded) return null;
		return {
			"@context": "https://schema.org",
			"@type": "BlogPosting",
			"@id": postUrl + "#article",
			mainEntityOfPage: { "@type": "WebPage", "@id": postUrl },
			headline: truncate(post.title, 110),
			description,
			image: DEFAULT_IMAGE,
			datePublished: toIso(post.createdAt),
			dateModified: toIso(post.updatedAt || post.createdAt),
			author: post.author
				? { "@type": "Person", name: post.author }
				: { "@type": "Organization", name: SITE_NAME },
			publisher: {
				"@type": "Organization",
				name: SITE_NAME,
				logo: { "@type": "ImageObject", url: DEFAULT_IMAGE },
			},
			wordCount: postPlainText(post.content).split(/\s+/).filter(Boolean).length,
		};
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [loaded, post, description, postUrl]);

	usePageMeta(
		loaded
			? {
					title: post.title + " | " + SITE_NAME,
					description,
					path: "/post/" + id,
					type: "article",
					jsonLd,
					article: {
						publishedTime: toIso(post.createdAt),
						modifiedTime: toIso(post.updatedAt || post.createdAt),
					},
			  }
			: isError
			? {
					title: "Article Not Found | " + SITE_NAME,
					path: "/post/" + id,
					noindex: true,
					canonical: false,
			  }
			: {}
	);

	if (isLoading) {
		return <Spinner />;
	}

	if (isError) {
		return (
			<div className='workspace-page'>
				<div className='site-container workspace-narrow'>
					<BackButton url='/posts' label='Back to Blog' />
					<div className='ui-alert ui-alert-danger'>Error: {message}</div>
				</div>
			</div>
		);
	}

	// Preserve direct-link load guard when URL is opened directly or refreshed
	if (!loaded) {
		return <Spinner />;
	}

	const minutes = readingTimeMinutes(post.content);
	const wasUpdated =
		post.updatedAt &&
		post.createdAt &&
		new Date(post.updatedAt) - new Date(post.createdAt) > 24 * 60 * 60 * 1000;
	const ctaPath = user ? "/dashboard" : "/register";

	return (
		<div className='workspace-page'>
			<div className='site-container workspace-narrow'>
				<div
					className='workspace-header workspace-header-row'
					style={{ marginBottom: "var(--space-4)" }}>
					<BackButton url='/posts' label='Back to Blog' />
					{user && user.token && user.isAdmin && (
						<button
							type='button'
							className='ui-btn ui-btn-secondary ui-btn-sm'
							onClick={() => navigate(`/edit/${id}`)}>
							Edit Post
						</button>
					)}
				</div>

				<article className='prose-card'>
					<header>
						<nav className='post-breadcrumb' aria-label='Breadcrumb'>
							<Link to='/'>Home</Link>
							<span aria-hidden='true'>/</span>
							<Link to='/posts'>Blog</Link>
						</nav>
						<h1>{post.title}</h1>
						{post.headline && <p className='post-deck'>{post.headline}</p>}
						<div className='article-meta'>
							{post.author && <span>By {post.author}</span>}
							{post.createdAt && (
								<span>
									Published{" "}
									<time dateTime={toIso(post.createdAt)}>
										{formatDate(post.createdAt)}
									</time>
								</span>
							)}
							{wasUpdated && (
								<span>
									Updated{" "}
									<time dateTime={toIso(post.updatedAt)}>
										{formatDate(post.updatedAt)}
									</time>
								</span>
							)}
							<span>{minutes} min read</span>
						</div>
					</header>

					<PostContent content={post.content} />
				</article>

				<aside className='post-cta' aria-labelledby='post-cta-title'>
					<div>
						<h2 id='post-cta-title'>Put these tips to work</h2>
						<p>
							Create tailored cover letters and resumes, find company contacts
							with personalized outreach drafts, and generate professional
							headshots.
						</p>
						<ul className='post-cta-links'>
							<li>
								<Link to='/new-job'>Cover letter generator</Link>
							</li>
							<li>
								<Link to='/resume-dashboard'>Resume tools</Link>
							</li>
							<li>
								<Link to='/networking-pro'>Networking &amp; outreach</Link>
							</li>
							<li>
								<Link to='/headshots'>AI headshots</Link>
							</li>
						</ul>
					</div>
					<Link to={ctaPath} className='ui-btn ui-btn-primary'>
						<span>{user ? "Go to Dashboard" : "Get Started Free"}</span>
						<FaArrowRight aria-hidden='true' size={12} />
					</Link>
				</aside>

				{related.length > 0 && (
					<section className='related-posts' aria-labelledby='related-posts-title'>
						<h2 id='related-posts-title'>Related articles</h2>
						<div className='blog-grid'>
							{related.map((item) => (
								<article key={item._id} className='blog-card'>
									<div className='blog-card-meta'>{formatDate(item.createdAt)}</div>
									<h3 className='blog-card-title'>
										<Link to={`/post/${item._id}`}>{item.title}</Link>
									</h3>
									{item.headline && (
										<p className='blog-card-excerpt'>{item.headline}</p>
									)}
									<div className='blog-card-footer'>
										<Link
											to={`/post/${item._id}`}
											className='ui-btn ui-btn-secondary ui-btn-sm'>
											<span>Read Article</span>
											<FaArrowRight aria-hidden='true' size={12} />
										</Link>
									</div>
								</article>
							))}
						</div>
					</section>
				)}
			</div>
		</div>
	);
}

export default Post;
