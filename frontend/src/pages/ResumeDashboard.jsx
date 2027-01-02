import React from "react";
import { Link } from "react-router-dom";
import { FaPlus, FaListUl, FaFileAlt } from "react-icons/fa";
import BackButton from "../components/BackButton";

function ResumeDashboard() {
	return (
		<div className='workspace-page'>
			<div className='site-container workspace-narrow'>
				<BackButton url='/dashboard' label='Back to Dashboard' />

				<header className='workspace-header'>
					<div className='section-eyebrow'>Resume Revision</div>
					<h1 className='workspace-title'>Revise an Existing Resume</h1>
					<p className='workspace-subtitle'>
						Tailor your current resume to match a target job description, or
						review the revised resumes you have already saved.
					</p>
				</header>

				<div className='hub-grid'>
					<article className='hub-card'>
						<div className='hub-card-head'>
							<div className='hub-card-icon' aria-hidden='true'>
								<FaPlus />
							</div>
							<div>
								<h2>Create Revised Resume</h2>
								<p>
									Paste your current resume and the target posting to generate an
									ATS-aligned revision.
								</p>
							</div>
						</div>
						<div className='hub-card-actions'>
							<Link to='/new-resume' className='ui-btn ui-btn-primary ui-btn-full'>
								<FaPlus aria-hidden='true' />
								<span>Create New Resume</span>
							</Link>
						</div>
					</article>

					<article className='hub-card'>
						<div className='hub-card-head'>
							<div className='hub-card-icon' aria-hidden='true'>
								<FaFileAlt />
							</div>
							<div>
								<h2>Saved Revisions</h2>
								<p>
									Open, copy, or download PDF copies of your previously revised
									resumes.
								</p>
							</div>
						</div>
						<div className='hub-card-actions'>
							<Link to='/resumes' className='ui-btn ui-btn-secondary ui-btn-full'>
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

export default ResumeDashboard;
