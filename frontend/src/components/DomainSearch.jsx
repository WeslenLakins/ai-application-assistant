import React, { useState, useEffect } from "react";
import axios from "axios";
import { useSelector } from "react-redux";
import OutreachDraft from "./OutreachDraft";
import { copyText } from "../utils/documentText";
import { toast } from "react-toastify";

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
	const [sortBy, setSortBy] = useState("confidence");
	const [seniorityFilter, setSeniorityFilter] = useState("");
	const [copiedEmail, setCopiedEmail] = useState(null);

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
		setSearchQuery("");
		setSeniorityFilter("");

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

	const seniorityOptions = Array.from(
		new Set(emails.map((email) => email.seniority).filter(Boolean))
	);

	useEffect(() => {
		const q = searchQuery.trim().toLowerCase();
		const results = emails.filter((email) => {
			const matchesText =
				!q ||
				[email.value, email.first_name, email.last_name, email.position, email.department]
					.filter(Boolean)
					.some((field) => String(field).toLowerCase().includes(q));
			const matchesSeniority = !seniorityFilter || email.seniority === seniorityFilter;
			return matchesText && matchesSeniority;
		});
		const fullName = (email) =>
			[email.first_name, email.last_name].filter(Boolean).join(" ").toLowerCase();
		const sorted = [...results].sort((a, b) => {
			if (sortBy === "name") return fullName(a).localeCompare(fullName(b));
			if (sortBy === "department")
				return String(a.department || "~").localeCompare(String(b.department || "~")) ||
					(b.confidence || 0) - (a.confidence || 0);
			return (b.confidence || 0) - (a.confidence || 0);
		});
		setFilteredEmails(sorted);
	}, [searchQuery, emails, sortBy, seniorityFilter]);

	const copyEmail = async (value) => {
		try {
			await copyText(value);
			setCopiedEmail(value);
			toast.success("Email address copied");
			setTimeout(() => setCopiedEmail((current) => (current === value ? null : current)), 2000);
		} catch (err) {
			toast.error("Could not copy the email address.");
		}
	};

	const isPresent = (value) =>
		value !== null &&
		value !== undefined &&
		String(value).trim() !== "" &&
		String(value).trim().toUpperCase() !== "N/A";
	const companyDetails = [
		["Company", companyInfo.organization],
		["Industry", companyInfo.industry],
		["Headcount", companyInfo.headcount],
		[
			"Location",
			[companyInfo.city, companyInfo.state, companyInfo.country].filter(isPresent).join(", "),
		],
		["Email Pattern", companyInfo.pattern],
	].filter(([, value]) => isPresent(value));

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
					<div className='contact-toolbar'>
						<div className='ui-field contact-toolbar-search'>
							<label className='visually-hidden' htmlFor='contact-filter'>
								Filter contacts
							</label>
							<input
								id='contact-filter'
								className='ui-input'
								type='search'
								value={searchQuery}
								onChange={(e) => setSearchQuery(e.target.value)}
								placeholder='Filter by name, email, title, or department...'
							/>
						</div>
						{seniorityOptions.length > 1 && (
							<div className='ui-field'>
								<label className='visually-hidden' htmlFor='contact-seniority'>
									Seniority
								</label>
								<select
									id='contact-seniority'
									className='ui-select'
									value={seniorityFilter}
									onChange={(e) => setSeniorityFilter(e.target.value)}>
									<option value=''>All seniority levels</option>
									{seniorityOptions.map((level) => (
										<option key={level} value={level}>
											{level.charAt(0).toUpperCase() + level.slice(1)}
										</option>
									))}
								</select>
							</div>
						)}
						<div className='ui-field'>
							<label className='visually-hidden' htmlFor='contact-sort'>
								Sort contacts
							</label>
							<select
								id='contact-sort'
								className='ui-select'
								value={sortBy}
								onChange={(e) => setSortBy(e.target.value)}>
								<option value='confidence'>Sort: best match</option>
								<option value='name'>Sort: name (A–Z)</option>
								<option value='department'>Sort: department</option>
							</select>
						</div>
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
										<div className='contact-email-row'>
											<span>
												<strong>Email:</strong> {email.value}
											</span>
											{email.value && (
												<button
													type='button'
													className='ui-btn ui-btn-ghost ui-btn-sm'
													onClick={() => copyEmail(email.value)}
													aria-label={"Copy email address " + email.value}>
													{copiedEmail === email.value ? "Copied" : "Copy"}
												</button>
											)}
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

					{(companyDetails.length > 0 || companyInfo.description) && (
						<div style={{ marginTop: "var(--space-8)", paddingTop: "var(--space-6)", borderTop: "1px solid var(--color-border)" }}>
							<h3 className='ui-card-title'>Company Overview</h3>
							<div className='doc-meta-grid' style={{ marginTop: "var(--space-4)" }}>
								{companyDetails.map(([label, value]) => (
									<div key={label} className='doc-meta-item'>
										<div className='doc-meta-label'>{label}</div>
										<div className='doc-meta-value'>{value}</div>
									</div>
								))}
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
