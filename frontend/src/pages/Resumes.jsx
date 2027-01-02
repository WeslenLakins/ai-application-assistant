import { useEffect } from "react";
import { Link } from "react-router-dom";
import { useSelector, useDispatch } from "react-redux";
import { FaPlus, FaFileAlt } from "react-icons/fa";
import { getResumes, reset } from "../features/resumes/resumeSlice";
import Spinner from "../components/Spinner";
import BackButton from "../components/BackButton";
import ResumeItem from "../components/ResumeItem";

function Resumes() {
	const { isLoading, isError, isSuccess, resumes, message } = useSelector(
		(state) => state.resume
	);

	const dispatch = useDispatch();

	useEffect(() => {
		return () => {
			if (isSuccess) {
				dispatch(reset());
			}
		};
	}, [isSuccess, dispatch]);

	useEffect(() => {
		dispatch(getResumes());
	}, [dispatch]);

	if (isLoading) {
		return <Spinner />;
	}

	return (
		<div className='workspace-page'>
			<div className='site-container'>
				<BackButton url='/resume-dashboard' label='Back to Resume Revision' />

				<header className='workspace-header workspace-header-row'>
					<div>
						<h1 className='workspace-title'>Saved Revised Resumes</h1>
						<p className='workspace-subtitle'>
							Open any revised resume to copy its text or download as a PDF.
						</p>
					</div>
					<div className='workspace-actions'>
						<Link to='/new-resume' className='ui-btn ui-btn-primary'>
							<FaPlus aria-hidden='true' />
							<span>New Revised Resume</span>
						</Link>
					</div>
				</header>

				{isError ? (
					<div className='ui-alert ui-alert-danger'>{message}</div>
				) : !resumes || resumes.length === 0 ? (
					<div className='ui-empty'>
						<div className='ui-empty-icon' aria-hidden='true'>
							<FaFileAlt />
						</div>
						<h2>No revised resumes yet</h2>
						<p>
							Paste your existing resume and a target job description to create
							your first tailored version.
						</p>
						<Link to='/new-resume' className='ui-btn ui-btn-primary'>
							<FaPlus aria-hidden='true' />
							<span>Create New Resume</span>
						</Link>
					</div>
				) : (
					<div className='resource-list'>
						<div className='resource-list-head'>
							<div>Date</div>
							<div>Position Title</div>
							<div>Company</div>
							<div>Action</div>
						</div>
						{resumes.map((resume) => (
							<ResumeItem key={resume._id} resume={resume} />
						))}
					</div>
				)}
			</div>
		</div>
	);
}

export default Resumes;
