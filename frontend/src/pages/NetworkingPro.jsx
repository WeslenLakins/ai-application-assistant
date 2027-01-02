import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import { useSelector } from "react-redux";
import { FaLock } from "react-icons/fa";
import DomainSearch from "../components/DomainSearch";
import SavedOutreachDrafts from "../components/SavedOutreachDrafts";
import Spinner from "../components/Spinner";
import BackButton from "../components/BackButton";

function NetworkingPro() {
	const { user } = useSelector((state) => state.auth);
	const [checking, setChecking] = useState(true);
	const [allowed, setAllowed] = useState(false);
	const [error, setError] = useState(null);

	useEffect(() => {
		let cancelled = false;
		const checkAccess = async () => {
			try {
				const response = await axios.get("/api/outreach/access", {
					headers: { Authorization: `Bearer ${user?.token}` },
				});
				if (!cancelled)
					setAllowed(Boolean(response.data && response.data.allowed));
			} catch (err) {
				if (!cancelled) {
					setAllowed(false);
					setError(
						"We couldn't check your subscription. Please refresh the page and try again."
					);
				}
			} finally {
				if (!cancelled) setChecking(false);
			}
		};
		checkAccess();
		return () => {
			cancelled = true;
		};
	}, [user]);

	if (checking) {
		return <Spinner />;
	}

	return (
		<div className='workspace-page'>
			<div className='site-container'>
				<BackButton url='/dashboard' label='Back to Dashboard' />

				<header className='workspace-header'>
					<div className='section-eyebrow'>Networking &amp; Outreach</div>
					<h1 className='workspace-title'>Connect Pro</h1>
					<p className='workspace-subtitle'>
						Find relevant contacts at a target company by domain, then draft a
						personalized outreach email you can review and send from your own
						inbox.
					</p>
				</header>

				{!allowed ? (
					<section className='upgrade-card'>
						<div className='upgrade-card-icon' aria-hidden='true'>
							<FaLock />
						</div>
						<h2>Connect Pro is included with a subscription</h2>
						<p>
							{error ||
								"Subscribe to search for contacts at any company and draft personalized outreach emails with AI."}
						</p>
						<Link to='/subscription' className='ui-btn ui-btn-primary ui-btn-lg'>
							View subscription options
						</Link>
					</section>
				) : (
					<>
						<div className='guide-steps'>
							<div className='guide-step'>
								<div className='guide-step-num'>1</div>
								<h3>Enter Domain</h3>
								<p>Type the target company domain (e.g. stripe.com).</p>
							</div>
							<div className='guide-step'>
								<div className='guide-step-num'>2</div>
								<h3>Filter Departments</h3>
								<p>Optionally narrow results to specific teams or functions.</p>
							</div>
							<div className='guide-step'>
								<div className='guide-step-num'>3</div>
								<h3>Review Contacts</h3>
								<p>Search results by name, role, or seniority.</p>
							</div>
							<div className='guide-step'>
								<div className='guide-step-num'>4</div>
								<h3>Draft &amp; Send</h3>
								<p>
									Generate a short outreach email, edit it, and send from your
									own email app.
								</p>
							</div>
						</div>

						<DomainSearch />
						<SavedOutreachDrafts token={user?.token} />
					</>
				)}
			</div>
		</div>
	);
}

export default NetworkingPro;
