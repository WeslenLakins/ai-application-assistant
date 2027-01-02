import { useEffect } from "react";
import { Link } from "react-router-dom";
import { useSelector, useDispatch } from "react-redux";
import { FaPlus, FaFileSignature } from "react-icons/fa";
import { getJobs, reset } from "../features/jobs/jobSlice";
import Spinner from "../components/Spinner";
import BackButton from "../components/BackButton";
import JobItem from "../components/JobItem";

function Jobs() {
	const { jobs, isLoading, isSuccess } = useSelector((state) => state.jobs);
	const dispatch = useDispatch();

	useEffect(() => {
		return () => {
			if (isSuccess) {
				dispatch(reset());
			}
		};
	}, [dispatch, isSuccess]);

	useEffect(() => {
		dispatch(getJobs());
	}, [dispatch]);

	if (isLoading) {
		return <Spinner />;
	}

	return (
		<div className='workspace-page'>
			<div className='site-container'>
				<BackButton url='/dashboard' label='Back to Dashboard' />

				<header className='workspace-header workspace-header-row'>
					<div>
						<h1 className='workspace-title'>Saved Cover Letters</h1>
						<p className='workspace-subtitle'>
							Review, copy, or download any cover letter you have generated.
						</p>
					</div>
					<div className='workspace-actions'>
						<Link to='/new-job' className='ui-btn ui-btn-primary'>
							<FaPlus aria-hidden='true' />
							<span>New Cover Letter</span>
						</Link>
					</div>
				</header>

				{!jobs || jobs.length === 0 ? (
					<div className='ui-empty'>
						<div className='ui-empty-icon' aria-hidden='true'>
							<FaFileSignature />
						</div>
						<h2>No cover letters yet</h2>
						<p>
							Paste a job description and your resume to generate your first
							tailored cover letter.
						</p>
						<Link to='/new-job' className='ui-btn ui-btn-primary'>
							<FaPlus aria-hidden='true' />
							<span>Generate Cover Letter</span>
						</Link>
					</div>
				) : (
					<div className='resource-list'>
						<div className='resource-list-head'>
							<div>Date Created</div>
							<div>Position Title</div>
							<div>Company</div>
							<div>Action</div>
						</div>
						{jobs.map((job) => (
							<JobItem key={job._id} job={job} />
						))}
					</div>
				)}
			</div>
		</div>
	);
}

export default Jobs;
