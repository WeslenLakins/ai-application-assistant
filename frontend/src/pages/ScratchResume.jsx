import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { useSelector, useDispatch } from "react-redux";
import { toast } from "react-toastify";
import {
	getScratchResumeById,
	reset,
} from "../features/scratchResumes/scratchResumeSlice";
import Spinner from "../components/Spinner";
import BackButton from "../components/BackButton";
import DocumentViewer from "../components/DocumentViewer";
import ResumeInsights from "../components/ResumeInsights";

function formatResumeText(resumeText) {
	if (!resumeText) return null;

	const sections = resumeText.split("\n\n").filter(Boolean);

	return sections.map((section, index) => {
		const [sectionHeader, ...content] = section.split("\n").filter(Boolean);
		const isWorkExperienceSection = sectionHeader === "WORK EXPERIENCE";

		return (
			<div key={index} className='resume-preview-section'>
				<h2>{sectionHeader}</h2>
				{isWorkExperienceSection ? (
					<ul>
						{content.map((item, lineIndex) => (
							<li key={lineIndex}>
								{!item.startsWith("•") ? "• " + item : item}
							</li>
						))}
					</ul>
				) : (
					<div>
						{content.map((item, lineIndex) => (
							<p key={lineIndex}>
								{sectionHeader !== "SKILLS" || item.startsWith("•")
									? item
									: "• " + item}
							</p>
						))}
					</div>
				)}
			</div>
		);
	});
}

function ScratchResume() {
	const { id } = useParams();
	const dispatch = useDispatch();
	const [liveText, setLiveText] = useState("");
	const { isLoading, isError, scratchResume, message } = useSelector(
		(state) => state.scratchResume
	);
	const { user } = useSelector((state) => state.auth);

	useEffect(() => {
		if (id) {
			dispatch(getScratchResumeById(id));
		}

		return () => {
			dispatch(reset());
		};
	}, [id, dispatch]);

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
				<BackButton url='/scratch-resumes' label='Back to Scratch Resumes' />

				<header className='workspace-header'>
					<h1 className='workspace-title'>
						{scratchResume?.jobTitle || "Generated Resume"}
					</h1>
					{scratchResume?.company && (
						<p className='workspace-subtitle'>{scratchResume.company}</p>
					)}
				</header>

				{!scratchResume?.scratchResume ? (
					<div className='ui-alert ui-alert-warning'>
						Resume data is not available.
					</div>
				) : (
					<>
						<DocumentViewer
							text={scratchResume.scratchResume}
							label='resume'
							baseName={["Resume", scratchResume.jobTitle, scratchResume.company]}
							saveUrl={"/api/scratch-resumes/" + id}
							saveField='scratchResume'
							token={user?.token}
							pdfFont='helvetica'
							renderText={formatResumeText}
							onTextChange={setLiveText}
						/>

						<ResumeInsights
							jobDescription={scratchResume.jobDescription || ""}
							resumeText={liveText || scratchResume.scratchResume}
						/>
					</>
				)}
			</div>
		</div>
	);
}

export default ScratchResume;
