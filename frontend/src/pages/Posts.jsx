import React, { useEffect } from "react";
import { useSelector, useDispatch } from "react-redux";
import { Link } from "react-router-dom";
import { FaArrowRight } from "react-icons/fa";
import { getPosts, reset } from "../features/posts/postSlice";
import Spinner from "../components/Spinner";
import { readingTimeMinutes } from "../utils/postContent";

function Posts() {
	const { posts, isLoading, isError, isSuccess, message } = useSelector(
		(state) => state.post
	);
	const { user } = useSelector((state) => state.auth);
	const dispatch = useDispatch();

	useEffect(() => {
		dispatch(getPosts());
		return () => {
			dispatch(reset());
		};
	}, [dispatch]);

	if (isLoading) {
		return <Spinner />;
	}

	return (
		<div className='workspace-page'>
			<div className='site-container'>
				<header className='workspace-header workspace-header-row'>
					<div>
						<div className='section-eyebrow'>Blog &amp; Guides</div>
						<h1 className='workspace-title'>Career &amp; Application Insights</h1>
						<p className='workspace-subtitle'>
							Practical guides on cover letters, resumes, networking, and
							landing interviews.
						</p>
					</div>
					{user && user.isAdmin && (
						<div className='workspace-actions'>
							<Link to='/new-post' className='ui-btn ui-btn-primary'>
								Create New Post
							</Link>
						</div>
					)}
				</header>

				{isError ? (
					<div className='ui-alert ui-alert-danger'>Error: {message}</div>
				) : isSuccess && posts.length > 0 ? (
					<div className='blog-grid'>
						{[...posts]
							.sort(
								(a, b) => new Date(b.createdAt) - new Date(a.createdAt)
							)
							.map((post) => (
							<article key={post._id || post.id} className='blog-card'>
								<div className='blog-card-meta'>
									By {post.author} &middot;{" "}
									<time dateTime={post.createdAt}>
										{new Date(post.createdAt).toLocaleDateString("en-US", {
											year: "numeric",
											month: "long",
											day: "numeric",
										})}
									</time>{" "}
									&middot; {readingTimeMinutes(post.content)} min read
								</div>
								<h2 className='blog-card-title'>
									<Link to={`/post/${post._id}`}>{post.title}</Link>
								</h2>
								<p className='blog-card-excerpt'>{post.headline}</p>
								<div className='blog-card-footer'>
									<Link
										to={`/post/${post._id}`}
										className='ui-btn ui-btn-secondary ui-btn-sm'>
										<span>Read Article</span>
										<FaArrowRight aria-hidden='true' size={12} />
									</Link>
								</div>
							</article>
						))}
					</div>
				) : (
					<div className='ui-empty'>
						<h2>No posts yet</h2>
						<p>Check back soon for new career and job-search articles.</p>
					</div>
				)}
			</div>
		</div>
	);
}

export default Posts;
