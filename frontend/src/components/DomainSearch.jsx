import React, { useState, useEffect } from "react";
import axios from "axios";
import { useSelector } from "react-redux";
import OutreachDraft from "./OutreachDraft";

function DomainSearch() {
	const [domain, setDomain] = useState("");
	const [emails, setEmails] = useState([]);
	const [filteredEmails, setFilteredEmails] = useState([]);
	const [searchQuery, setSearchQuery] = useState("");
	const [companyInfo, setCompanyInfo] = useState({});
	const [selectedDepartments, setSelectedDepartments] = useState([]);
	const [loading, setLoading] = useState(false);
	const [error, setError] = useState(null);
	const [draftIndex, setDraftIndex] = useState(null);

	const { user } = useSelector((state) => state.auth);

	const departments = [
		"executive",
		"it",
		"finance",
		"management",
		"sales",
		"legal",
		"support",
		"hr",
		"marketing",
		"communication",
		"education",
		"design",
		"health",
		"operations",
	];

	const toggleDepartment = (department) => {
		setSelectedDepartments((prev) =>
			prev.includes(department)
				? prev.filter((dep) => dep !== department)
				: [...prev, department]
		);
	};

	const handleSearch = async () => {
		setLoading(true);
		setError(null);
		setEmails([]);
		setCompanyInfo({});
		setDraftIndex(null);

		if (!domain) {
			setError("Please enter a domain name.");
			setLoading(false);
			return;
		}

		const departmentsQuery = selectedDepartments.join(",");
		try {
			// Replace the direct call with a call to your backend
			const response = await axios.post(
				"/api/domain-search",
				{
					domain,
					departments: departmentsQuery,
				},
				{
					headers: {
						Authorization: `Bearer ${user?.token}`,
					},
				}
			);
			const found = Array.isArray(response.data && response.data.emails) ? response.data.emails : [];
			setEmails(found);
			setFilteredEmails(found); // Initialize filteredEmails with all emails
			setCompanyInfo(response.data);
		} catch (error) {
			const message =
				error.response && error.response.data && error.response.data.message;
			setError(
				error.response && [401, 402, 403, 429].includes(error.response.status) && message
					? message
					: "An error occurred while searching the domain."
			);
		} finally {
			setLoading(false);
		}
	};

	useEffect(() => {
		const q = searchQuery.toLowerCase();
		const results = emails.filter((email) =>
			[email.value, email.first_name, email.last_name, email.position]
				.filter(Boolean)
				.some((field) => String(field).toLowerCase().includes(q))
		);
		setFilteredEmails(results);
	}, [searchQuery, emails]);

	return (
		<div className='ui-card'>
			<h2 className='ui-card-title'>Company Contact Search</h2>
			<p className='ui-card-desc'>
				Enter a company domain and optionally filter by department.
			</p>

			<div className='ui-form'>
				<div className='ui-field'>
					<label className='ui-label' htmlFor='domain-input'>
						Company Domain
					</label>
					<input
						id='domain-input'
						className='ui-input'
						type='text'
						value={domain}
						onChange={(e) => setDomain(e.target.value)}
						placeholder='e.g. example.com'
					/>
				</div>

				<div className='ui-field'>
					<span className='ui-label'>Departments (optional)</span>
					<div className='skill-chip-grid'>
						{departments.map((department) => {
							const checked = selectedDepartments.includes(department);
							return (
								<label
									key={department}
									className={`skill-chip ${checked ? "is-checked" : ""}`}>
									<input
										type='checkbox'
										value={department}
										checked={checked}
										onChange={() => toggleDepartment(department)}
									/>
									<span>
										{department.charAt(0).toUpperCase() + department.slice(1)}
									</span>
								</label>
							);
						})}
					</div>
				</div>

				<div>
					<button
						type='button'
						className='ui-btn ui-btn-primary ui-btn-lg'
						onClick={handleSearch}
						disabled={loading}>
						{loading ? "Searching..." : "Search Contacts"}
					</button>
				</div>

				{error && <div className='ui-alert ui-alert-danger'>{error}</div>}
			</div>

			{(emails.length > 0 || Object.keys(companyInfo).length > 0) && (
				<div style={{ marginTop: "var(--space-8)", paddingTop: "var(--space-6)", borderTop: "1px solid var(--color-border)" }}>
					<h3 className='ui-card-title'>Search Results ({filteredEmails.length})</h3>
					<div className='ui-field' style={{ marginTop: "var(--space-3)" }}>
						<input
							className='ui-input'
							type='text'
							value={searchQuery}
							onChange={(e) => setSearchQuery(e.target.value)}
							placeholder='Filter results by name, title, or department...'
						/>
					</div>

					{filteredEmails.length > 0 ? (
						<div className='contact-grid'>
							{filteredEmails.map((email, index) => (
								<div key={index} className='contact-card'>
									<div className='contact-card-head'>
										<div>
											<h4 className='contact-card-name'>
												{email.first_name || email.last_name
													? `${email.first_name || ""} ${email.last_name || ""}`.trim()
													: `Contact #${index + 1}`}
											</h4>
											{email.position && (
												<p className='contact-card-role'>{email.position}</p>
											)}
										</div>
										<span className='pricing-pill'>
											{email.confidence}% match
										</span>
									</div>

									<div className='contact-meta'>
										<div>
											<strong>Email:</strong> {email.value} ({email.type})
										</div>
										{email.department && (
											<div>
												<strong>Department:</strong> {email.department}
												{email.seniority ? ` · ${email.seniority}` : ""}
											</div>
										)}
										{email.phone_number && (
											<div>
												<strong>Phone:</strong> {email.phone_number}
											</div>
										)}
										{email.linkedin && (
											<div>
												<a
													href={email.linkedin}
													target='_blank'
													rel='noopener noreferrer'>
													LinkedIn Profile
												</a>
											</div>
										)}
										{email.twitter && (
											<div>
												<a
													href={`https://twitter.com/${email.twitter}`}
													target='_blank'
													rel='noopener noreferrer'>
													@{email.twitter}
												</a>
											</div>
										)}
									</div>

									{draftIndex === email ? (
										<OutreachDraft
											contact={email}
											company={companyInfo.organization || ""}
											domain={companyInfo.domain || domain}
											token={user?.token}
											onClose={() => setDraftIndex(null)}
										/>
									) : (
										<div style={{ marginTop: "auto" }}>
											<button
												type='button'
												className='ui-btn ui-btn-secondary ui-btn-sm ui-btn-full'
												onClick={() => setDraftIndex(email)}>
												Draft outreach email
											</button>
										</div>
									)}
								</div>
							))}
						</div>
					) : (
						<p className='ui-card-desc' style={{ marginTop: "var(--space-4)" }}>
							No contacts match your filter.
						</p>
					)}

					{Object.keys(companyInfo).length > 0 && (
						<div style={{ marginTop: "var(--space-8)", paddingTop: "var(--space-6)", borderTop: "1px solid var(--color-border)" }}>
							<h3 className='ui-card-title'>Company Overview</h3>
							<div className='doc-meta-grid' style={{ marginTop: "var(--space-4)" }}>
								<div className='doc-meta-item'>
									<div className='doc-meta-label'>Company</div>
									<div className='doc-meta-value'>{companyInfo.organization || "N/A"}</div>
								</div>
								<div className='doc-meta-item'>
									<div className='doc-meta-label'>Industry</div>
									<div className='doc-meta-value'>{companyInfo.industry || "N/A"}</div>
								</div>
								<div className='doc-meta-item'>
									<div className='doc-meta-label'>Headcount</div>
									<div className='doc-meta-value'>{companyInfo.headcount || "N/A"}</div>
								</div>
								<div className='doc-meta-item'>
									<div className='doc-meta-label'>Location</div>
									<div className='doc-meta-value'>
										{[companyInfo.city, companyInfo.state, companyInfo.country].filter(Boolean).join(", ") || "N/A"}
									</div>
								</div>
								<div className='doc-meta-item'>
									<div className='doc-meta-label'>Email Pattern</div>
									<div className='doc-meta-value'>{companyInfo.pattern || "N/A"}</div>
								</div>
							</div>
							{companyInfo.description && (
								<p className='ui-card-desc'>{companyInfo.description}</p>
							)}
						</div>
					)}
				</div>
			)}
		</div>
	);
}

export default DomainSearch;
