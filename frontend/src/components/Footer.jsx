import React from "react";
import { Link } from "react-router-dom";
import { useSelector } from "react-redux";
import {
	FaFacebook,
	FaInstagram,
	FaLinkedin,
	FaYoutube,
	FaBriefcase,
} from "react-icons/fa";

function Footer() {
	const { user } = useSelector((state) => state.auth);
	const pricingPath = user ? "/subscription" : "/#pricing";

	return (
		<footer className='site-footer'>
			<div className='site-container'>
				<div className='site-footer-grid'>
					<div className='site-footer-brand'>
						<Link to='/' className='site-brand'>
							<span className='site-brand-mark' aria-hidden='true'>
								<FaBriefcase size={16} />
							</span>
							<span className='site-brand-name'>AI Application Assistant</span>
						</Link>
						<p className='site-footer-tagline'>
							AI-powered tools for tailored cover letters, ATS-ready resumes,
							networking outreach drafts, and professional headshots.
						</p>
						<div className='site-footer-socials'>
							<a
								href='https://www.facebook.com/profile.php?id=61554165300225'
								target='_blank'
								rel='noopener noreferrer'
								aria-label='Facebook'
								className='site-footer-social'>
								<FaFacebook />
							</a>
							<a
								href='https://www.instagram.com/aiapplicationassistant/'
								target='_blank'
								rel='noopener noreferrer'
								aria-label='Instagram'
								className='site-footer-social'>
								<FaInstagram />
							</a>
							<a
								href='https://www.linkedin.com/company/ai-application-assistant/'
								target='_blank'
								rel='noopener noreferrer'
								aria-label='LinkedIn'
								className='site-footer-social'>
								<FaLinkedin />
							</a>
							<a
								href='https://www.youtube.com/channel/UCoRBqqnjSJKohGIW3qNimaw'
								target='_blank'
								rel='noopener noreferrer'
								aria-label='YouTube'
								className='site-footer-social'>
								<FaYoutube />
							</a>
						</div>
					</div>

					<div className='site-footer-col'>
						<h4>Tools</h4>
						<div className='site-footer-links'>
							<Link to='/dashboard'>Cover Letters</Link>
							<Link to='/resume-dashboard'>Resumes</Link>
							<Link to='/networking-pro'>Networking &amp; Outreach</Link>
							<Link to='/headshots'>AI Headshots</Link>
						</div>
					</div>

					<div className='site-footer-col'>
						<h4>Product</h4>
						<div className='site-footer-links'>
							<Link to={pricingPath}>Pricing</Link>
							<Link to='/#how-it-works'>How It Works</Link>
							<Link to='/#faq'>FAQ</Link>
							<Link to='/posts'>Blog</Link>
						</div>
					</div>

					<div className='site-footer-col'>
						<h4>Company</h4>
						<div className='site-footer-links'>
							<Link to='/'>Home</Link>
							<Link to='/about'>About</Link>
							<Link to='/contact'>Contact</Link>
						</div>
					</div>

					<div className='site-footer-col'>
						<h4>Legal</h4>
						<div className='site-footer-links'>
							<Link to='/privacy'>Privacy Policy</Link>
							<Link to='/terms'>Terms of Service</Link>
							<Link to='/cookies'>Cookie Policy</Link>
						</div>
					</div>
				</div>

				<div className='site-footer-bottom'>
					<p>
						&copy; 2023-{new Date().getFullYear()} AI Application Assistant. All
						rights reserved.
					</p>
					<p>Built for job seekers and recruiters.</p>
				</div>
			</div>
		</footer>
	);
}

export default Footer;
