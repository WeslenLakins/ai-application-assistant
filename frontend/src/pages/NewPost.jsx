import React, { useEffect, useState } from "react";
import { useSelector, useDispatch } from "react-redux";
import { useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import { createPost, reset } from "../features/posts/postSlice";
import Spinner from "../components/Spinner";
import BackButton from "../components/BackButton";

function NewPost() {
	const { user } = useSelector((state) => state.auth);
	const { isError, isLoading, isSuccess, message } = useSelector(
		(state) => state.post
	);

	const [title, setTitle] = useState("");
	const [content, setContent] = useState("");
	const [headline, setHeadline] = useState("");
	const [author, setAuthor] = useState("");

	const dispatch = useDispatch();
	const navigate = useNavigate();

	useEffect(() => {
		if (isError) {
			toast.error(message);
		}

		if (isSuccess) {
			toast.success(message);
			dispatch(reset());
			navigate("/posts");
		}

		dispatch(reset());
	}, [isError, isSuccess, message, dispatch, navigate]);

	const onSubmit = (e) => {
		e.preventDefault();
		dispatch(createPost({ title, content, headline, author }, user.token));
	};

	if (isLoading) {
		return <Spinner />;
	}

	return (
		<div className='workspace-page'>
			<div className='site-container workspace-narrow'>
				<BackButton url='/posts' label='Back to Blog' />
				<header className='workspace-header'>
					<h1 className='workspace-title'>Create New Post</h1>
					<p className='workspace-subtitle'>
						Publish a new article to the AI Application Assistant blog.
					</p>
				</header>

				<div className='ui-card'>
					<form className='ui-form' onSubmit={onSubmit}>
						<div className='ui-field'>
							<label className='ui-label' htmlFor='author'>
								Author
							</label>
							<input
								className='ui-input'
								type='text'
								id='author'
								value={author}
								onChange={(e) => setAuthor(e.target.value)}
								placeholder='Your name'
								required
							/>
						</div>
						<div className='ui-field'>
							<label className='ui-label' htmlFor='title'>
								Title
							</label>
							<input
								className='ui-input'
								type='text'
								id='title'
								value={title}
								onChange={(e) => setTitle(e.target.value)}
								placeholder='Title of the post'
								required
							/>
						</div>
						<div className='ui-field'>
							<label className='ui-label' htmlFor='headline'>
								Headline / Summary
							</label>
							<input
								className='ui-input'
								type='text'
								id='headline'
								value={headline}
								onChange={(e) => setHeadline(e.target.value)}
								placeholder='Short summary shown on the blog index'
								required
							/>
						</div>
						<div className='ui-field'>
							<label className='ui-label' htmlFor='content'>
								Content
							</label>
							<textarea
								id='content'
								rows={10}
								value={content}
								onChange={(e) => setContent(e.target.value)}
								placeholder='Write the post content here...'
								className='ui-textarea'
								required
							/>
						</div>
						<button
							type='submit'
							className='ui-btn ui-btn-primary ui-btn-lg ui-btn-full'>
							Publish Post
						</button>
					</form>
				</div>
			</div>
		</div>
	);
}

export default NewPost;
