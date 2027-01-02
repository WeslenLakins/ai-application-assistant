import React from "react";
import { Link } from "react-router-dom";
import { useSelector } from "react-redux";
import {
	FaFileSignature,
	FaFileAlt,
	FaEnvelopeOpenText,
	FaCameraRetro,
	FaArrowRight,
} from "react-icons/fa";

function About() {
	const { user } = useSelector((state) => state.auth);
	const ctaPath = user ? "/dashboard" : "/register";

	return (
		<div className='workspace-page'>
			<div className='site-container workspace-narrow'>
				<header className='workspace-header'>
					<div className='section-eyebrow'>About Us</div>
					<h1 className='workspace-title'>What is AI Application Assistant?</h1>
					<p className='workspace-subtitle'>
						AI Application Assistant is a practical career toolkit built to help
						job seekers and recruiters prepare stronger, role-specific
						application materials in a fraction of the time.
					</p>
				</header>

				<section className='ui-card'>
					<h2 className='ui-card-title'>Four tools in one workspace</h2>
					<p className='ui-card-desc'>
						Every feature is designed to keep you in control: AI handles the
						heavy lifting on first drafts, while you review, edit, and send
						everything yourself.
					</p>

					<div className='features-grid'>
						<div className='feature-card'>
							<div className='feature-icon' aria-hidden='true'>
								<FaFileSignature />
							</div>
							<h3>Tailored Cover Letters</h3>
							<p>
								Match your skills and experience directly to a job posting&apos;s
								requirements, then copy or download as a PDF.
							</p>
						</div>
						<div className='feature-card'>
							<div className='feature-icon' aria-hidden='true'>
								<FaFileAlt />
							</div>
							<h3>ATS-Ready Resumes</h3>
							<p>
								Revise an existing resume for a specific role or build a new
								structured resume from scratch.
							</p>
						</div>
						<div className='feature-card'>
							<div className='feature-icon' aria-hidden='true'>
								<FaEnvelopeOpenText />
							</div>
							<h3>Networking &amp; Outreach</h3>
							<p>
								Find contacts at target companies by domain and generate
								personalized outreach email drafts you can send from your own
								inbox.
							</p>
						</div>
						<div className='feature-card'>
							<div className='feature-icon' aria-hidden='true'>
								<FaCameraRetro />
							</div>
							<h3>AI Headshots</h3>
							<p>
								Upload casual photos and generate clean, studio-style headshots
								saved permanently to your account.
							</p>
						</div>
					</div>
				</section>

				<section className='ui-card'>
					<h2 className='ui-card-title'>Simple, transparent pricing</h2>
					<p className='ui-card-desc'>
						Create a free account with no credit card required to try cover
						letter generation. Paid subscriptions are{" "}
						<strong>$6.99/month</strong> for Individual and{" "}
						<strong>$25.99/month</strong> for Enterprise, with a free trial
						option and one-click cancellation anytime.
					</p>
					<div className='workspace-actions'>
						<Link to={ctaPath} className='ui-btn ui-btn-primary'>
							<span>{user ? "Open Dashboard" : "Get Started Free"}</span>
							<FaArrowRight aria-hidden='true' />
						</Link>
						<Link to='/contact' className='ui-btn ui-btn-secondary'>
							Contact Us
						</Link>
					</div>
				</section>
			</div>
		</div>
	);
}

export default About;
