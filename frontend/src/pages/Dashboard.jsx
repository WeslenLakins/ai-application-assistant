import { Link } from "react-router-dom";
import { useSelector } from "react-redux";
import {
	FaFileSignature,
	FaFileAlt,
	FaUsers,
	FaCameraRetro,
	FaMicrophone,
	FaUserTie,
	FaPlus,
	FaListUl,
	FaArrowRight,
} from "react-icons/fa";
import { track } from "@vercel/analytics";

function Dashboard() {
	const { user } = useSelector((state) => state.auth);

	const handleGenerateCoverLetterClick = () => {
		track("Generate Cover Letter Clicked");
	};

	const handleReviewCoverLettersClick = () => {
		track("Review Cover Letters Clicked");
	};

	const firstName = user?.name ? user.name.split(" ")[0] : null;

	return (
		<div className='workspace-page'>
			<div className='site-container'>
				<header className='workspace-header workspace-header-row'>
					<div>
						<div className='section-eyebrow'>Workspace</div>
						<h1 className='workspace-title'>
							{firstName ? `Welcome back, ${firstName}` : "Application Workspace"}
						</h1>
						<p className='workspace-subtitle'>
							Choose a tool below to create tailored cover letters, build or
							revise resumes, find networking contacts, or generate headshots.
						</p>
					</div>
					<div className='workspace-actions'>
						<Link
							to='/new-job'
							className='ui-btn ui-btn-primary'
							onClick={handleGenerateCoverLetterClick}>
							<FaPlus aria-hidden='true' />
							<span>New Cover Letter</span>
						</Link>
					</div>
				</header>

				<div className='hub-grid'>
					<article className='hub-card'>
						<div className='hub-card-head'>
							<div className='hub-card-icon' aria-hidden='true'>
								<FaFileSignature />
							</div>
							<div>
								<h2>Cover Letters</h2>
								<p>
									Generate role-specific cover letters matched to any job
									description and your resume, then copy or download as PDF.
								</p>
							</div>
						</div>
						<div className='hub-card-actions hub-card-actions-row'>
							<Link
								to='/new-job'
								className='ui-btn ui-btn-primary'
								onClick={handleGenerateCoverLetterClick}>
								<FaPlus aria-hidden='true' />
								<span>Generate New</span>
							</Link>
							<Link
								to='/jobs'
								className='ui-btn ui-btn-secondary'
								onClick={handleReviewCoverLettersClick}>
								<FaListUl aria-hidden='true' />
								<span>View Saved</span>
							</Link>
						</div>
					</article>

					<article className='hub-card'>
						<div className='hub-card-head'>
							<div className='hub-card-icon' aria-hidden='true'>
								<FaFileAlt />
							</div>
							<div>
								<h2>Resumes</h2>
								<p>
									Tailor an existing resume to a specific posting or build a
									structured resume from scratch.
								</p>
							</div>
						</div>
						<div className='hub-card-actions hub-card-actions-row'>
							<Link to='/resume-dashboard' className='ui-btn ui-btn-primary'>
								<span>Revise Existing</span>
								<FaArrowRight aria-hidden='true' />
							</Link>
							<Link
								to='/scratch-resume-dashboard'
								className='ui-btn ui-btn-secondary'>
								<span>Build from Scratch</span>
							</Link>
						</div>
					</article>

					<article className='hub-card'>
						<div className='hub-card-head'>
							<div className='hub-card-icon' aria-hidden='true'>
								<FaUsers />
							</div>
							<div>
								<h2>Networking &amp; Outreach</h2>
								<p>
									Find contacts at target companies by domain and generate
									personalized outreach email drafts to review and send yourself.
								</p>
							</div>
						</div>
						<div className='hub-card-actions hub-card-actions-row'>
							<Link to='/networking-pro' className='ui-btn ui-btn-primary'>
								<span>Open Connect Pro</span>
								<FaArrowRight aria-hidden='true' />
							</Link>
						</div>
					</article>

					<article className='hub-card'>
						<div className='hub-card-head'>
							<div className='hub-card-icon' aria-hidden='true'>
								<FaMicrophone />
							</div>
							<div>
								<h2>AI Interview Practice</h2>
								<p>
									Practice live voice interviews with company- and role-specific
									questions, natural follow-ups, and an instant scorecard.
								</p>
							</div>
						</div>
						<div className='hub-card-actions hub-card-actions-row'>
							<Link to='/interviews' className='ui-btn ui-btn-primary'>
								<span>Start Practice</span>
								<FaArrowRight aria-hidden='true' />
							</Link>
						</div>
					</article>

					<article className='hub-card'>
						<div className='hub-card-head'>
							<div className='hub-card-icon' aria-hidden='true'>
								<FaUserTie />
							</div>
							<div>
								<h2>Business AI Screening</h2>
								<p>
									Enterprise hiring teams: generate shareable first-round voice
									screening links and review candidate scorecards &amp; transcripts.
								</p>
							</div>
						</div>
						<div className='hub-card-actions hub-card-actions-row'>
							<Link to='/screening' className='ui-btn ui-btn-primary'>
								<span>Manage Screenings</span>
								<FaArrowRight aria-hidden='true' />
							</Link>
						</div>
					</article>

					<article className='hub-card'>
						<div className='hub-card-head'>
							<div className='hub-card-icon' aria-hidden='true'>
								<FaCameraRetro />
							</div>
							<div>
								<h2>Professional Headshots</h2>
								<p>
									Upload casual photos and generate clean, studio-style AI
									headshots saved permanently to your account.
								</p>
							</div>
						</div>
						<div className='hub-card-actions hub-card-actions-row'>
							<Link to='/new-headshot' className='ui-btn ui-btn-primary'>
								<FaPlus aria-hidden='true' />
								<span>Generate Headshots</span>
							</Link>
							<Link to='/headshots' className='ui-btn ui-btn-secondary'>
								<FaListUl aria-hidden='true' />
								<span>View Gallery</span>
							</Link>
						</div>
					</article>
				</div>
			</div>
		</div>
	);
}

export default Dashboard;
