import React, { useEffect } from "react";
import { getPost } from "../features/posts/postSlice";
import { useDispatch, useSelector } from "react-redux";
import { useParams, useNavigate } from "react-router-dom";
import Spinner from "../components/Spinner";
import BackButton from "../components/BackButton";

function Post() {
	const { id } = useParams();
	const dispatch = useDispatch();
	const navigate = useNavigate();

	const { post, isLoading, isError, message } = useSelector(
		(state) => state.post
	);
	const { user } = useSelector((state) => state.auth);

	useEffect(() => {
		dispatch(getPost(id));
	}, [dispatch, id]);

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
	if (!post || !post._id || typeof post.content !== "string") {
		return <Spinner />;
	}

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

	const paragraphs = post.content
		.split("\n")
		.filter((line) => line.trim() !== "")
		.map((paragraph, index) => <p key={index}>{paragraph}</p>);

	return (
		<div className='workspace-page'>
			<div className='site-container workspace-narrow'>
				<div className='workspace-header workspace-header-row' style={{ marginBottom: "var(--space-4)" }}>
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
					<h1>{post.title}</h1>
					<div className='article-meta'>
						<span>By {post.author}</span>
						<span>Published {formatDate(post.createdAt)}</span>
						{post.updatedAt && (
							<span>Updated {formatDate(post.updatedAt)}</span>
						)}
					</div>
					<div>{paragraphs}</div>
				</article>
			</div>
		</div>
	);
}

export default Post;
