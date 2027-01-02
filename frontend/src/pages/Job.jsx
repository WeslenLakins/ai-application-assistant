import { useEffect } from "react";
import { toast } from "react-toastify";
import { useSelector, useDispatch } from "react-redux";
import { useParams } from "react-router-dom";
import { CopyToClipboard } from "react-copy-to-clipboard";
import { jsPDF } from "jspdf";
import { FaCopy, FaDownload } from "react-icons/fa";
import { getJob } from "../features/jobs/jobSlice";
import BackButton from "../components/BackButton";
import Spinner from "../components/Spinner";

function Job() {
	const { job, isLoading, isError, message } = useSelector(
		(state) => state.jobs
	);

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

	const downloadCoverLetter = () => {
		const doc = new jsPDF();
		const text = doc.splitTextToSize(job.coverLetter || "", 180);
		doc.text(text, 10, 10);
		doc.save("AIApplicationAssistant-CoverLetter.pdf");
	};

	return (
		<div className='workspace-page'>
			<div className='site-container workspace-narrow'>
				<BackButton url='/jobs' label='Back to Cover Letters' />

				<header className='workspace-header workspace-header-row'>
					<div>
						<h1 className='workspace-title'>
							{job.jobTitle || "Cover Letter"}
						</h1>
						<p className='workspace-subtitle'>
							Created{" "}
							{job.createdAt
								? new Date(job.createdAt).toLocaleString("en-US")
								: ""}
						</p>
					</div>
					<div className='workspace-actions'>
						<CopyToClipboard
							text={job.coverLetter || ""}
							onCopy={() => toast.success("Cover letter copied to clipboard!")}>
							<button type='button' className='ui-btn ui-btn-secondary'>
								<FaCopy aria-hidden='true' />
								<span>Copy Text</span>
							</button>
						</CopyToClipboard>
						<button
							type='button'
							className='ui-btn ui-btn-primary'
							onClick={downloadCoverLetter}>
							<FaDownload aria-hidden='true' />
							<span>Download PDF</span>
						</button>
					</div>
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

				<article className='doc-paper'>
					{job.coverLetter &&
						job.coverLetter
							.split("\n")
							.filter((line) => line.trim() !== "")
							.map((paragraph, index) => <p key={index}>{paragraph}</p>)}
				</article>
			</div>
		</div>
	);
}

export default Job;
