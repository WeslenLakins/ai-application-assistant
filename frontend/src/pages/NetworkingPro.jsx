import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import { useSelector } from "react-redux";
import DomainSearch from "../components/DomainSearch";
import SavedOutreachDrafts from "../components/SavedOutreachDrafts";
import Spinner from "../components/Spinner";

function NetworkingPro() {
	const { user } = useSelector((state) => state.auth);
	const [checking, setChecking] = useState(true);
	const [allowed, setAllowed] = useState(false);
	const [error, setError] = useState(null);

	useEffect(() => {
		let cancelled = false;
		const checkAccess = async () => {
			try {
				// The backend decides access from the subscriptions collection,
				// using the same active-subscription rule as the cover letter limit.
				const response = await axios.get("/api/outreach/access", {
					headers: { Authorization: `Bearer ${user?.token}` },
				});
				if (!cancelled) setAllowed(Boolean(response.data && response.data.allowed));
			} catch (err) {
				if (!cancelled) {
					setAllowed(false);
					setError("We couldn't check your subscription. Please refresh the page and try again.");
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
		<div className='hunter-tools'>
			<section className='heading'>
				<h1>Connect Pro</h1>
				<p>
					Introducing ConnectPro - your strategic advantage in professional
					networking and recruitment. Find contacts at a target company, then
					draft a personalized outreach email that you can review and send
					yourself from your own email app.
				</p>
			</section>

			{!allowed ? (
				<section className='networking-upgrade'>
					<h2>Connect Pro is included with a subscription</h2>
					<p>
						{error ||
							"Subscribe to search for contacts at any company and draft personalized outreach emails with AI."}
					</p>
					<Link to='/subscription' className='btn btn-block'>
						View subscription options
					</Link>
				</section>
			) : (
				<>
					<div className='domain-search-guide'>
						<h2>How it Works:</h2>
						<ol>
							<li>
								<strong>Enter the Domain:</strong> Start by entering the domain name
								of the target company into the domain search input field. This is
								the foundational step that triggers the search process.
							</li>
							<li>
								<strong>Select Departments:</strong> For a more focused search, add
								filters to search for contacts within specific departments.
							</li>
							<li>
								<strong>Initiate Search:</strong> Click the 'Search' button to begin
								the search. The system will then query the database for email
								addresses and other contact information associated with the domain
								you provided.
							</li>
							<li>
								<strong>Draft an Outreach Email:</strong> Click "Draft outreach
								email" on a contact to generate a short email. Edit it, copy it,
								or open it in your email app. We never send email for you.
							</li>
						</ol>
					</div>

					<DomainSearch />
					<SavedOutreachDrafts token={user?.token} />
				</>
			)}
		</div>
	);
}

export default NetworkingPro;
