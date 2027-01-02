import { useEffect, useState } from "react";
import { toast } from "react-toastify";
import { useSelector, useDispatch } from "react-redux";
import { useParams } from "react-router-dom";
import { getResumeById, reset } from "../features/resumes/resumeSlice";
import Spinner from "../components/Spinner";
import BackButton from "../components/BackButton";
import DocumentViewer from "../components/DocumentViewer";
import ResumeInsights from "../components/ResumeInsights";

function Resume() {
	const { id } = useParams();
	const dispatch = useDispatch();
	const [liveText, setLiveText] = useState("");

	const { isLoading, isError, isSuccess, resume, message } = useSelector(
		(state) => state.resume
	);
	const { user } = useSelector((state) => state.auth);

	useEffect(() => {
		if (id) {
			dispatch(getResumeById(id));
		}
	}, [dispatch, id]);

	useEffect(() => {
		return () => {
			if (isSuccess) {
				dispatch(reset());
			}
		};
	}, [isSuccess, dispatch]);

	useEffect(() => {
		if (isError) {
			toast.error(message);
		}
	}, [isError, message]);

	if (isLoading) {
		return <Spinner />;
	}

	return (
		<div className='workspace-page'>
			<div className='site-container workspace-narrow'>
				<BackButton url='/resumes' label='Back to Resumes' />

				<header className='workspace-header'>
					<h1 className='workspace-title'>
						{resume.jobTitle || "Revised Resume"}
					</h1>
					<p className='workspace-subtitle'>
						Created{" "}
						{resume.createdAt
							? new Date(resume.createdAt).toLocaleString("en-US")
							: ""}
					</p>
				</header>

				<div className='doc-meta-grid'>
					<div className='doc-meta-item'>
						<div className='doc-meta-label'>Job Title</div>
						<div className='doc-meta-value'>{resume.jobTitle || "—"}</div>
					</div>
					<div className='doc-meta-item'>
						<div className='doc-meta-label'>Company</div>
						<div className='doc-meta-value'>{resume.company || "—"}</div>
					</div>
					<div className='doc-meta-item'>
						<div className='doc-meta-label'>Location</div>
						<div className='doc-meta-value'>{resume.location || "—"}</div>
					</div>
				</div>

				<DocumentViewer
					text={resume.newResume || ""}
					label='resume'
					baseName={["Resume", resume.jobTitle, resume.company]}
					saveUrl={"/api/resumes/" + id}
					saveField='newResume'
					token={user?.token}
					pdfFont='helvetica'
					onTextChange={setLiveText}
				/>

				<ResumeInsights
					jobDescription={resume.jobDescription || ""}
					resumeText={liveText || resume.newResume || ""}
				/>
			</div>
		</div>
	);
}

export default Resume;
