import React, { useState, useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import { useSelector } from "react-redux";
import { track } from "@vercel/analytics";
import {
	FaFileAlt,
	FaFileSignature,
	FaEnvelopeOpenText,
	FaCameraRetro,
	FaMicrophone,
	FaUserTie,
	FaCheck,
	FaCheckCircle,
	FaChevronDown,
	FaArrowRight,
} from "react-icons/fa";

const FEATURES = [
	{
		icon: FaFileSignature,
		title: "Tailored Cover Letters",
		description:
			"Paste any job description and your resume to generate a role-specific cover letter aligned with the employer's exact requirements and keywords.",
	},
	{
		icon: FaFileAlt,
		title: "ATS-Ready Resumes",
		description:
			"Revise your existing resume for a target posting or build a clean, structured resume from scratch and export it when you're ready to apply.",
	},
	{
		icon: FaEnvelopeOpenText,
		title: "Networking & AI Outreach",
		description:
			"Search for relevant contacts at target companies by domain and generate personalized outreach email drafts you can review and send yourself.",
	},
	{
		icon: FaMicrophone,
		title: "Live Voice AI Interview Practice",
		description:
			"Practice realistic spoken interviews tailored to a specific company and role, complete with natural follow-ups and a detailed scorecard.",
	},
	{
		icon: FaUserTie,
		title: "Business AI Screening Agent",
		description:
			"Enterprise hiring teams can create role-specific first-round voice screenings, send candidate links, and review ranked scorecards and transcripts.",
	},
	{
		icon: FaCameraRetro,
		title: "Professional AI Headshots",
		description:
			"Upload a few casual photos and generate clean, studio-style headshots ready for LinkedIn, resumes, and personal portfolios.",
	},
];

const STEPS = [
	{
		number: "1",
		title: "Create your free account",
		description:
			"Sign up in seconds with email or Google—no credit card required to get started.",
	},
	{
		number: "2",
		title: "Add your details & target role",
		description:
			"Paste a job description, upload your resume, enter a company domain, or add photos depending on the tool.",
	},
	{
		number: "3",
		title: "Generate, review & apply",
		description:
			"Edit your tailored cover letter, resume, outreach draft, or headshots and save everything in one dashboard.",
	},
];

const PRICING_PLANS = [
	{
		name: "Individual",
		badge: "Most Popular",
		featured: true,
		price: "$6.99",
		interval: "/month",
		description:
			"Everything you need to run a focused, modern job search from first draft to interview.",
		features: [
			"Unlimited tailored cover letters",
			"Resume revision & scratch resume builder",
			"Company contact search & AI outreach drafts",
			"Live voice AI interview practice & scorecards",
			"Professional AI headshot generation",
			"Saved history for all application materials",
		],
	},
	{
		name: "Enterprise",
		badge: "Recruiters & Teams",
		featured: false,
		price: "$25.99",
		interval: "/month",
		description:
			"Designed for recruiters, career coaches, and high-volume applicants managing multiple roles.",
		features: [
			"Everything included in Individual",
			"Business AI Screening Agent & shareable candidate links",
			"Automated first-round voice interviews & candidate scorecards",
			"Built for hiring teams, recruiters & high-volume workflows",
			"Cancel anytime with no long-term contract",
		],
	},
];

const FAQS = [
	{
		question: "Can I try AI Application Assistant for free?",
		answer:
			"Yes. Creating an account is free and requires no credit card. You can try cover letter generation right away, and paid plans also include a free trial option.",
	},
	{
		question: "What is included in a paid subscription?",
		answer:
			"Paid plans unlock unlimited tailored cover letters, resume revision and building tools, networking contact search with AI outreach email drafts, and AI headshot generation.",
	},
	{
		question: "Does the networking tool send emails on my behalf?",
		answer:
			"No. It helps you find relevant contacts at a company and drafts personalized outreach emails so you can review, customize, and send them yourself from your own inbox.",
	},
	{
		question: "How does AI headshot generation work?",
		answer:
			"Upload clear photos of yourself from the headshots page, pick your style preferences, and the app generates a set of professional headshots saved permanently to your account.",
	},
	{
		question: "Can I cancel my subscription at any time?",
		answer:
			"Yes. You can cancel in one click from your Subscription page. Your access continues through the end of your current billing period.",
	},
];

function Home() {
	const { user } = useSelector((state) => state.auth);
	const location = useLocation();
	const [openFaq, setOpenFaq] = useState(0);

	// Logged-out visitors go to sign up; logged-in users go straight to the product.
	const ctaPath = user ? "/new-job" : "/register";
	const pricingCtaPath = user ? "/subscription" : "/register";

	useEffect(() => {
		if (location.hash) {
			const id = location.hash.replace("#", "");
			const el = document.getElementById(id);
			if (el) {
				el.scrollIntoView({ behavior: "smooth" });
			}
		}
	}, [location.hash]);

	const handleTryForFreeClick = () => {
		track("Try for Free Clicked");
	};

	const handleBeatTheBotsClick = () => {
		track("Beat the Bots Clicked");
	};

	return (
		<div className='home-page'>
			{/* Hero */}
			<section className='landing-hero'>
				<div className='site-container landing-hero-grid'>
					<div>
						<div className='section-eyebrow'>AI-Powered Career Toolkit</div>
						<h1 className='landing-hero-title'>
							Land interviews faster with{" "}
							<span className='landing-hero-accent'>tailored applications</span>
						</h1>
						<p className='landing-hero-subtitle'>
							Create role-specific cover letters and ATS-friendly resumes, find
							company contacts with personalized outreach drafts, and generate
							professional headshots—all in one place.
						</p>
						<div className='landing-hero-actions'>
							<Link
								to={ctaPath}
								className='ui-btn ui-btn-primary ui-btn-lg'
								onClick={handleTryForFreeClick}>
								<span>{user ? "Go to Workspace" : "Get Started Free"}</span>
								<FaArrowRight aria-hidden='true' />
							</Link>
							<a
								href={user ? "/subscription" : "#pricing"}
								className='ui-btn ui-btn-secondary ui-btn-lg'>
								View Pricing
							</a>
						</div>
						<div className='landing-hero-note'>
							<span>
								<FaCheckCircle aria-hidden='true' /> Free account, no credit card
								required
							</span>
							<span>
								<FaCheckCircle aria-hidden='true' /> Plans from $6.99/month
							</span>
						</div>
					</div>

					{/* Lightweight product preview card (zero external image requests) */}
					<div className='hero-preview-card' aria-label='Product preview'>
						<div className='hero-preview-bar'>
							<div className='hero-preview-dots' aria-hidden='true'>
								<span />
								<span />
								<span />
							</div>
							<span className='hero-preview-label'>Application Workspace</span>
						</div>
						<div className='hero-preview-body'>
							<div className='hero-preview-pill-row'>
								<span className='hero-preview-pill is-active'>
									<FaFileSignature aria-hidden='true' /> Cover Letter
								</span>
								<span className='hero-preview-pill'>
									<FaFileAlt aria-hidden='true' /> Resume
								</span>
								<span className='hero-preview-pill'>
									<FaEnvelopeOpenText aria-hidden='true' /> Outreach
								</span>
								<span className='hero-preview-pill'>
									<FaCameraRetro aria-hidden='true' /> Headshots
								</span>
							</div>

							<div className='hero-preview-doc'>
								<div className='hero-preview-doc-head'>
									<span className='hero-preview-doc-title'>
										Senior Product Manager — Tailored Draft
									</span>
									<span className='hero-preview-badge'>ATS Aligned</span>
								</div>
								<p>
									Dear Hiring Team, I am excited to apply for the Senior Product
									Manager role. Over the past five years, I have led cross-functional
									launches that improved onboarding conversion and retention...
								</p>
								<p>
									My background in roadmap prioritization, customer discovery, and
									analytics aligns directly with your goals for Q2 growth.
								</p>
							</div>

							<div className='hero-preview-footer'>
								<div className='hero-preview-mini'>
									<div className='hero-preview-mini-label'>Networking</div>
									<div className='hero-preview-mini-val'>
										Contacts + Email Drafts
									</div>
								</div>
								<div className='hero-preview-mini'>
									<div className='hero-preview-mini-label'>Headshots</div>
									<div className='hero-preview-mini-val'>
										Studio-Style AI Portraits
									</div>
								</div>
							</div>
						</div>
					</div>
				</div>
			</section>

			{/* 4 Tools Features Section */}
			<section id='features' className='section-block'>
				<div className='site-container'>
					<div className='section-header'>
						<div className='section-eyebrow'>Four Focused Tools</div>
						<h2 className='section-title'>
							Everything you need for every stage of your job search
						</h2>
						<p className='section-subtitle'>
							Stop juggling blank documents and generic templates. Generate
							tailored materials and keep them organized in one workspace.
						</p>
					</div>

					<div className='features-grid'>
						{FEATURES.map((feature) => {
							const Icon = feature.icon;
							return (
								<article key={feature.title} className='feature-card'>
									<div className='feature-icon' aria-hidden='true'>
										<Icon />
									</div>
									<h3>{feature.title}</h3>
									<p>{feature.description}</p>
								</article>
							);
						})}
					</div>
				</div>
			</section>

			{/* How It Works */}
			<section id='how-it-works' className='section-block section-block-muted'>
				<div className='site-container'>
					<div className='section-header'>
						<div className='section-eyebrow'>How It Works</div>
						<h2 className='section-title'>
							From job posting to polished application in minutes
						</h2>
						<p className='section-subtitle'>
							A straightforward three-step workflow built to save hours on every
							application.
						</p>
					</div>

					<div className='steps-grid'>
						{STEPS.map((step) => (
							<div key={step.number} className='step-card'>
								<div className='step-number'>{step.number}</div>
								<h3>{step.title}</h3>
								<p>{step.description}</p>
							</div>
						))}
					</div>
				</div>
			</section>

			{/* Pricing Teaser */}
			<section id='pricing' className='section-block'>
				<div className='site-container'>
					<div className='section-header'>
						<div className='section-eyebrow'>Simple Pricing</div>
						<h2 className='section-title'>
							Straightforward plans, cancel anytime
						</h2>
						<p className='section-subtitle'>
							Start with a free account, or unlock the full toolkit with an
							Individual or Enterprise subscription.
						</p>
					</div>

					<div className='pricing-grid'>
						{PRICING_PLANS.map((plan) => (
							<div
								key={plan.name}
								className={`pricing-card ${plan.featured ? "is-featured" : ""}`}>
								<div className='pricing-card-top'>
									<h3 className='pricing-card-name'>{plan.name}</h3>
									<span className='pricing-pill'>{plan.badge}</span>
								</div>
								<p className='pricing-card-desc'>{plan.description}</p>
								<div className='pricing-amount-row'>
									<span className='pricing-amount'>{plan.price}</span>
									<span className='pricing-interval'>{plan.interval}</span>
								</div>
								<ul className='pricing-feature-list'>
									{plan.features.map((item) => (
										<li key={item}>
											<FaCheck aria-hidden='true' />
											<span>{item}</span>
										</li>
									))}
								</ul>
								<div className='pricing-card-actions'>
									<Link
										to={pricingCtaPath}
										className={`ui-btn ui-btn-full ${
											plan.featured ? "ui-btn-primary" : "ui-btn-secondary"
										}`}
										onClick={handleTryForFreeClick}>
										{user ? "Manage Plan" : "Start Free Account"}
									</Link>
								</div>
							</div>
						))}
					</div>

					<p className='pricing-footnote'>
						Free trial available on paid plans after sign-up. Cancel anytime from
						your account.
					</p>
				</div>
			</section>

			{/* FAQ */}
			<section id='faq' className='section-block section-block-muted'>
				<div className='site-container'>
					<div className='section-header'>
						<div className='section-eyebrow'>FAQ</div>
						<h2 className='section-title'>Common questions</h2>
						<p className='section-subtitle'>
							Quick answers about accounts, tools, and billing.
						</p>
					</div>

					<div className='faq-list'>
						{FAQS.map((item, idx) => {
							const isOpen = openFaq === idx;
							return (
								<div
									key={item.question}
									className={`faq-item ${isOpen ? "is-open" : ""}`}>
									<button
										type='button'
										className='faq-trigger'
										aria-expanded={isOpen}
										onClick={() => setOpenFaq(isOpen ? -1 : idx)}>
										<span>{item.question}</span>
										<FaChevronDown className='faq-icon' aria-hidden='true' />
									</button>
									{isOpen && <div className='faq-panel'>{item.answer}</div>}
								</div>
							);
						})}
					</div>
				</div>
			</section>

			{/* Final CTA */}
			<section className='section-block'>
				<div className='site-container'>
					<div className='cta-banner'>
						<h2>Ready to stand out on your next application?</h2>
						<p>
							Create your free account today and put AI to work on your cover
							letters, resumes, networking outreach, and headshots.
						</p>
						<Link
							to={ctaPath}
							className='ui-btn ui-btn-white ui-btn-lg'
							onClick={handleBeatTheBotsClick}>
							<span>{user ? "Open Dashboard" : "Get Started Free"}</span>
							<FaArrowRight aria-hidden='true' />
						</Link>
					</div>
				</div>
			</section>
		</div>
	);
}

export default Home;
