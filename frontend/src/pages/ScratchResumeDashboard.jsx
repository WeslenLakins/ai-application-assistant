import React from "react";
import { Link } from "react-router-dom";
import { FaPlus, FaListUl, FaFile } from "react-icons/fa";
import BackButton from "../components/BackButton";

function ScratchResumeDashboard() {
	return (
		<div className='workspace-page'>
			<div className='site-container workspace-narrow'>
				<BackButton url='/dashboard' label='Back to Dashboard' />

				<header className='workspace-header'>
					<div className='section-eyebrow'>Resume Builder</div>
					<h1 className='workspace-title'>Build a Resume from Scratch</h1>
					<p className='workspace-subtitle'>
						Answer structured prompts about your education, experience, and
						skills to generate a tailored resume from scratch.
					</p>
				</header>

				<div className='hub-grid'>
					<article className='hub-card'>
						<div className='hub-card-head'>
							<div className='hub-card-icon' aria-hidden='true'>
								<FaPlus />
							</div>
							<div>
								<h2>Start New Resume</h2>
								<p>
									Fill in your contact info, education, work history, and target
									job description to build a resume.
								</p>
							</div>
						</div>
						<div className='hub-card-actions'>
							<Link
								to='/new-scratch-resume'
								className='ui-btn ui-btn-primary ui-btn-full'>
								<FaPlus aria-hidden='true' />
								<span>Create from Scratch</span>
							</Link>
						</div>
					</article>

					<article className='hub-card'>
						<div className='hub-card-head'>
							<div className='hub-card-icon' aria-hidden='true'>
								<FaFile />
							</div>
							<div>
								<h2>Saved Scratch Resumes</h2>
								<p>
									View and copy the structured resumes you have built in your
									account.
								</p>
							</div>
						</div>
						<div className='hub-card-actions'>
							<Link
								to='/scratch-resumes'
								className='ui-btn ui-btn-secondary ui-btn-full'>
								<FaListUl aria-hidden='true' />
								<span>View Saved Resumes</span>
							</Link>
						</div>
					</article>
				</div>
			</div>
		</div>
	);
}

export default ScratchResumeDashboard;
