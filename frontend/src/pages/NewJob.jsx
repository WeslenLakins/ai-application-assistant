import { useState, useEffect } from "react";
import { useSelector, useDispatch } from "react-redux";
import { useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import { FaInfoCircle } from "react-icons/fa";
import { createJob, reset } from "../features/jobs/jobSlice";
import Spinner from "../components/Spinner";
import BackButton from "../components/BackButton";

function NewJob() {
	const { isLoading, isError, isSuccess, message, job } = useSelector(
		(state) => state.jobs
	);

	const [jobTitle, setJobTitle] = useState("");
	const [company, setCompany] = useState("");
	const [location, setLocation] = useState("");
	const [jobDescription, setJobDescription] = useState("");
	const [resume, setResume] = useState("");
	const [tone, setTone] = useState("professional");

	const dispatch = useDispatch();
	const navigate = useNavigate();

	useEffect(() => {
		if (isError) {
			toast.error(message);
			dispatch(reset());
		}

		if (isSuccess) {
			const createdId = job && job._id;
			dispatch(reset());
			navigate(createdId ? "/job/" + createdId : "/jobs");
		}
	}, [isError, isSuccess, message, dispatch, navigate, job]);

	const onSubmit = (e) => {
		e.preventDefault();
		dispatch(createJob({ jobTitle, company, location, jobDescription, resume, tone }));
	};

	if (isLoading) {
		return <Spinner />;
	}

	return (
		<div className='workspace-page'>
			<div className='site-container workspace-narrow'>
				<BackButton url='/dashboard' label='Back to Dashboard' />

				<header className='workspace-header'>
					<h1 className='workspace-title'>Generate Cover Letter</h1>
					<p className='workspace-subtitle'>
						Enter the target role details and paste your resume to create a
						tailored cover letter.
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
									placeholder='e.g. Senior Product Manager'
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
									placeholder='e.g. Acme Corp'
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
								placeholder='e.g. Remote or New York, NY'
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
								placeholder='Paste the full job description or project requirements here...'
								value={jobDescription}
								onChange={(e) => setJobDescription(e.target.value)}
								required
							/>
						</div>

						<div className='ui-field'>
							<label className='ui-label' htmlFor='resume'>
								Your Resume or Background
							</label>
							<textarea
								name='resume'
								id='resume'
								className='ui-textarea'
								rows={6}
								placeholder='Paste your resume text or key skills and experience here...'
								value={resume}
								onChange={(e) => setResume(e.target.value)}
								required
							/>
						</div>

						<div className='ui-field'>
							<label className='ui-label' htmlFor='tone'>
								Tone
							</label>
							<select
								id='tone'
								name='tone'
								className='ui-select'
								value={tone}
								onChange={(e) => setTone(e.target.value)}>
								<option value='professional'>Professional (default)</option>
								<option value='enthusiastic'>Enthusiastic</option>
								<option value='formal'>Formal</option>
								<option value='concise'>Concise</option>
							</select>
							<p className='ui-field-hint'>
								Choose how the letter should sound. You can edit the letter
								after it is generated.
							</p>
						</div>

						<button
							type='submit'
							className='ui-btn ui-btn-primary ui-btn-lg ui-btn-full'>
							Generate Cover Letter
						</button>
					</form>
				</div>

				<div className='ui-alert ui-alert-info' style={{ marginTop: "var(--space-6)" }}>
					<FaInfoCircle aria-hidden='true' />
					<div>
						<strong>Generation time:</strong> Creating a tailored cover letter
						can take up to 2 minutes. Please keep this tab open until it
						finishes.
					</div>
				</div>
			</div>
		</div>
	);
}

export default NewJob;
