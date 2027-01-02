import React, { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { getPost, updatePost } from "../features/posts/postSlice";
import Spinner from "../components/Spinner";
import BackButton from "../components/BackButton";

function UpdatePost() {
	const { id } = useParams();
	const navigate = useNavigate();
	const dispatch = useDispatch();

	const { post, isLoading, isError, message } = useSelector(
		(state) => state.post
	);

	const [title, setTitle] = useState("");
	const [headline, setHeadline] = useState("");
	const [content, setContent] = useState("");

	useEffect(() => {
		if (post) {
			setTitle(post.title || "");
			setHeadline(post.headline || "");
			setContent(post.content || "");
		}
	}, [post]);

	useEffect(() => {
		if (id) {
			dispatch(getPost(id));
		}
	}, [dispatch, id]);

	const handleSubmit = (e) => {
		e.preventDefault();
		dispatch(updatePost({ id, title, headline, content }));
		navigate("/posts");
	};

	if (isLoading) return <Spinner />;

	return (
		<div className='workspace-page'>
			<div className='site-container workspace-narrow'>
				<BackButton url={`/post/${id}`} label='Back to Post' />
				<header className='workspace-header'>
					<h1 className='workspace-title'>Edit Post</h1>
				</header>
				{isError ? (
					<div className='ui-alert ui-alert-danger'>Error: {message}</div>
				) : (
					<div className='ui-card'>
						<form className='ui-form' onSubmit={handleSubmit}>
							<div className='ui-field'>
								<label className='ui-label' htmlFor='title'>
									Title
								</label>
								<input
									type='text'
									id='title'
									name='title'
									className='ui-input'
									value={title}
									onChange={(e) => setTitle(e.target.value)}
								/>
							</div>
							<div className='ui-field'>
								<label className='ui-label' htmlFor='headline'>
									Headline
								</label>
								<input
									type='text'
									id='headline'
									name='headline'
									className='ui-input'
									value={headline}
									onChange={(e) => setHeadline(e.target.value)}
								/>
							</div>
							<div className='ui-field'>
								<label className='ui-label' htmlFor='content'>
									Content
								</label>
								<textarea
									id='content'
									name='content'
									rows={10}
									className='ui-textarea'
									value={content}
									onChange={(e) => setContent(e.target.value)}
								/>
							</div>
							<button
								type='submit'
								className='ui-btn ui-btn-primary ui-btn-lg'>
								Update Post
							</button>
						</form>
					</div>
				)}
			</div>
		</div>
	);
}

export default UpdatePost;
