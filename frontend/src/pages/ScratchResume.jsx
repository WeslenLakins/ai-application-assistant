import React, { useEffect } from "react";
import { useParams } from "react-router-dom";
import { useSelector, useDispatch } from "react-redux";
import { toast } from "react-toastify";
import { FaCopy } from "react-icons/fa";
import {
	getScratchResumeById,
	reset,
} from "../features/scratchResumes/scratchResumeSlice";
import Spinner from "../components/Spinner";
import BackButton from "../components/BackButton";

function ScratchResume() {
	const { id } = useParams();
	const dispatch = useDispatch();
	const { isLoading, isError, scratchResume, message } = useSelector(
		(state) => state.scratchResume
	);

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

	const handleCopy = () => {
		if (!scratchResume?.scratchResume) return;
		navigator.clipboard
			.writeText(scratchResume.scratchResume)
			.then(() => toast.success("Resume copied to clipboard!"))
			.catch((err) => toast.error("Failed to copy resume: " + err));
	};

	const formatResumeText = (resumeText) => {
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
									{!item.startsWith("•") ? `• ${item}` : item}
								</li>
							))}
						</ul>
					) : (
						<div>
							{content.map((item, lineIndex) => (
								<p key={lineIndex}>
									{sectionHeader !== "SKILLS" || item.startsWith("•")
										? item
										: `• ${item}`}
								</p>
							))}
						</div>
					)}
				</div>
			);
		});
	};

	if (isLoading) {
		return <Spinner />;
	}

	return (
		<div className='workspace-page'>
			<div className='site-container workspace-narrow'>
				<BackButton url='/scratch-resumes' label='Back to Scratch Resumes' />

				<header className='workspace-header workspace-header-row'>
					<div>
						<h1 className='workspace-title'>
							{scratchResume?.jobTitle || "Generated Resume"}
						</h1>
						{scratchResume?.company && (
							<p className='workspace-subtitle'>{scratchResume.company}</p>
						)}
					</div>
					{scratchResume?.scratchResume && (
						<div className='workspace-actions'>
							<button
								type='button'
								className='ui-btn ui-btn-primary'
								onClick={handleCopy}>
								<FaCopy aria-hidden='true' />
								<span>Copy Text</span>
							</button>
						</div>
					)}
				</header>

				{!scratchResume?.scratchResume ? (
					<div className='ui-alert ui-alert-warning'>
						Resume data is not available.
					</div>
				) : (
					<article className='doc-paper'>
						{formatResumeText(scratchResume.scratchResume)}
					</article>
				)}
			</div>
		</div>
	);
}

export default ScratchResume;
