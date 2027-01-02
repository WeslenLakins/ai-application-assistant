import { useEffect } from "react";
import { toast } from "react-toastify";
import { useSelector, useDispatch } from "react-redux";
import { useParams } from "react-router-dom";
import { getJob } from "../features/jobs/jobSlice";
import BackButton from "../components/BackButton";
import Spinner from "../components/Spinner";
import DocumentViewer from "../components/DocumentViewer";

function Job() {
	const { job, isLoading, isError, message } = useSelector(
		(state) => state.jobs
	);
	const { user } = useSelector((state) => state.auth);

	const dispatch = useDispatch();
	const { jobId } = useParams();

	useEffect(() => {
		if (isError) {
			toast.error(message);
		}

		dispatch(getJob(jobId));
		// eslint-disable-next-line
	}, [isError, message, jobId]);

	if (isLoading) {
		return <Spinner />;
	}

	if (isError) {
		return (
			<div className='workspace-page'>
				<div className='site-container workspace-narrow'>
					<BackButton url='/jobs' label='Back to Cover Letters' />
					<div className='ui-alert ui-alert-danger'>
						Something went wrong loading this cover letter.
					</div>
				</div>
			</div>
		);
	}

	return (
		<div className='workspace-page'>
			<div className='site-container workspace-narrow'>
				<BackButton url='/jobs' label='Back to Cover Letters' />

				<header className='workspace-header'>
					<h1 className='workspace-title'>
						{job.jobTitle || "Cover Letter"}
					</h1>
					<p className='workspace-subtitle'>
						Created{" "}
						{job.createdAt
							? new Date(job.createdAt).toLocaleString("en-US")
							: ""}
					</p>
				</header>

				<div className='doc-meta-grid'>
					<div className='doc-meta-item'>
						<div className='doc-meta-label'>Job Title</div>
						<div className='doc-meta-value'>{job.jobTitle || "—"}</div>
					</div>
					<div className='doc-meta-item'>
						<div className='doc-meta-label'>Company</div>
						<div className='doc-meta-value'>{job.company || "—"}</div>
					</div>
					<div className='doc-meta-item'>
						<div className='doc-meta-label'>Location</div>
						<div className='doc-meta-value'>{job.location || "—"}</div>
					</div>
				</div>

				<DocumentViewer
					text={job.coverLetter || ""}
					label='cover letter'
					baseName={["Cover Letter", job.jobTitle, job.company]}
					saveUrl={"/api/jobs/" + jobId}
					saveField='coverLetter'
					token={user?.token}
					pdfFont='times'
				/>
			</div>
		</div>
	);
}

export default Job;
