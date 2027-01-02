import React, { useState, useEffect } from "react";
import { useSelector, useDispatch } from "react-redux";
import { useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import { FaInfoCircle } from "react-icons/fa";
import { createResume, reset } from "../features/resumes/resumeSlice";
import Spinner from "../components/Spinner";
import BackButton from "../components/BackButton";

const NewResume = () => {
	const user = useSelector((state) => state.auth);
	const { isLoading, isError, isSuccess, message, resume: createdResume } =
		useSelector((state) => state.resume);

	const navigate = useNavigate();
	const dispatch = useDispatch();

	const [resume, setResume] = useState("");
	const [company, setCompany] = useState("");
	const [location, setLocation] = useState("");
	const [jobDescription, setJobDescription] = useState("");
	const [jobTitle, setJobTitle] = useState("");

	useEffect(() => {
		if (isError) {
			toast.error(message);
			dispatch(reset());
		}

		if (isSuccess) {
			const createdId = createdResume && createdResume._id;
			dispatch(reset());
			toast.success("Resume created successfully!");
			navigate(createdId ? "/resume/" + createdId : "/resumes");
		}
	}, [isError, isSuccess, message, dispatch, navigate, createdResume]);

	const onSubmit = (e) => {
		e.preventDefault();

		const resumeData = {
			jobTitle,
			company,
			location,
			jobDescription,
			currentResume: resume,
		};

		dispatch(createResume(resumeData, user.user.token));
	};

	if (isLoading) {
		return <Spinner />;
	}

	return (
		<div className='workspace-page'>
			<div className='site-container workspace-narrow'>
				<BackButton url='/resume-dashboard' label='Back to Resume Revision' />

				<header className='workspace-header'>
					<h1 className='workspace-title'>Create Revised Resume</h1>
					<p className='workspace-subtitle'>
						Provide the target role details and your existing resume to generate
						an updated, tailored draft.
					</p>
				</header>

				<div className='ui-card'>
					<form className='ui-form' onSubmit={onSubmit}>
						<div className='ui-form-grid ui-form-grid-2'>
							<div className='ui-field'>
								<label className='ui-label' htmlFor='jobTitle'>
									Job Title
								</label>
								<input
									type='text'
									name='jobTitle'
									id='jobTitle'
									className='ui-input'
									placeholder='e.g. Financial Analyst'
									value={jobTitle}
									onChange={(e) => setJobTitle(e.target.value)}
									required
								/>
							</div>

							<div className='ui-field'>
								<label className='ui-label' htmlFor='company'>
									Company or Client
								</label>
								<input
									type='text'
									name='company'
									id='company'
									className='ui-input'
									placeholder='e.g. Northstar Capital'
									value={company}
									onChange={(e) => setCompany(e.target.value)}
									required
								/>
							</div>
						</div>

						<div className='ui-field'>
							<label className='ui-label' htmlFor='location'>
								Location
							</label>
							<input
								type='text'
								name='location'
								id='location'
								className='ui-input'
								placeholder='e.g. Remote or Chicago, IL'
								value={location}
								onChange={(e) => setLocation(e.target.value)}
							/>
						</div>

						<div className='ui-field'>
							<label className='ui-label' htmlFor='jobDescription'>
								Job Description
							</label>
							<textarea
								name='jobDescription'
								id='jobDescription'
								className='ui-textarea'
								rows={6}
								placeholder='Copy and paste the job description or project requirements here...'
								value={jobDescription}
								onChange={(e) => setJobDescription(e.target.value)}
								required
							/>
						</div>

						<div className='ui-field'>
							<label className='ui-label' htmlFor='resume'>
								Current Resume
							</label>
							<textarea
								name='resume'
								id='resume'
								className='ui-textarea'
								rows={7}
								placeholder='Paste your existing resume text here...'
								value={resume}
								onChange={(e) => setResume(e.target.value)}
								required
							/>
						</div>

						<button
							type='submit'
							className='ui-btn ui-btn-primary ui-btn-lg ui-btn-full'>
							Generate Revised Resume
						</button>
					</form>
				</div>

				<div
					className='ui-alert ui-alert-info'
					style={{ marginTop: "var(--space-6)" }}>
					<FaInfoCircle aria-hidden='true' />
					<div>
						<strong>Generation time:</strong> Creating a revised resume can take
						up to 2 minutes. Please keep this page open until it completes.
					</div>
				</div>
			</div>
		</div>
	);
};

export default NewResume;
