import React, { useEffect, useState, useCallback } from "react";
import { Link } from "react-router-dom";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";
import {
	FaLock,
	FaPlus,
	FaCopy,
	FaUsers,
	FaMagic,
	FaArrowRight,
	FaPause,
	FaPlay,
	FaTimesCircle,
} from "react-icons/fa";
import Spinner from "../components/Spinner";
import { getApiErrorMessage } from "../utils/apiError";
import {
	listScreeningCampaigns,
	suggestScreeningQuestions,
	createScreeningCampaign,
	updateScreeningCampaign,
} from "../utils/interviewService";
import "../styles/interviews.css";

function ScreeningDashboard() {
	const { user } = useSelector((state) => state.auth);
	const token = user && user.token;

	const [loading, setLoading] = useState(true);
	const [paywallError, setPaywallError] = useState(null);
	const [campaigns, setCampaigns] = useState([]);
	const [usage, setUsage] = useState(null);
	const [showCreateForm, setShowCreateForm] = useState(false);

	// New campaign form
	const [companyName, setCompanyName] = useState("");
	const [roleTitle, setRoleTitle] = useState("");
	const [jobDescription, setJobDescription] = useState("");
	const [mustHavesText, setMustHavesText] = useState("");
	const [questionsText, setQuestionsText] = useState("");
	const [maxCandidates, setMaxCandidates] = useState(15);
	const [passScoreThreshold, setPassScoreThreshold] = useState(70);
	const [suggesting, setSuggesting] = useState(false);
	const [creating, setCreating] = useState(false);

	const loadCampaigns = useCallback(async () => {
		if (!token) return;
		setLoading(true);
		setPaywallError(null);
		try {
			const data = await listScreeningCampaigns(token);
			setCampaigns(data.campaigns || []);
			setUsage(data.usage || null);
		} catch (err) {
			if (err?.response?.status === 402) {
				setPaywallError(
					err.response.data?.message ||
						"Business AI Screening requires an Enterprise subscription ($25.99/mo)."
				);
			} else {
				toast.error(getApiErrorMessage(err, "Failed to load screening campaigns."));
			}
		} finally {
			setLoading(false);
		}
	}, [token]);

	useEffect(() => {
		loadCampaigns();
	}, [loadCampaigns]);

	const handleSuggestQuestions = async () => {
		if (!companyName.trim() || !roleTitle.trim() || !jobDescription.trim()) {
			toast.error("Enter company name, role title, and job description first.");
			return;
		}
		setSuggesting(true);
		try {
			const data = await suggestScreeningQuestions(
				{
					companyName: companyName.trim(),
					roleTitle: roleTitle.trim(),
					jobDescription: jobDescription.trim(),
					mustHaveQualifications: mustHavesText,
				},
				token
			);
			setQuestionsText((data.questions || []).join("\n"));
			toast.success("Generated tailored screening questions. Edit them as needed!");
		} catch (err) {
			toast.error(getApiErrorMessage(err, "Could not generate questions."));
		} finally {
			setSuggesting(false);
		}
	};

	const handleCreateCampaign = async (e) => {
		e.preventDefault();
		if (!companyName.trim() || !roleTitle.trim() || !jobDescription.trim()) {
			toast.error("Company name, role title, and job description are required.");
			return;
		}
		setCreating(true);
		try {
			const data = await createScreeningCampaign(
				{
					companyName: companyName.trim(),
					roleTitle: roleTitle.trim(),
					jobDescription: jobDescription.trim(),
					mustHaveQualifications: mustHavesText,
					questions: questionsText,
					maxCandidates: Number(maxCandidates) || 15,
					passScoreThreshold: Number(passScoreThreshold) || 70,
				},
				token
			);
			setCampaigns((prev) => [data.campaign, ...prev]);
			setShowCreateForm(false);
			setCompanyName("");
			setRoleTitle("");
			setJobDescription("");
			setMustHavesText("");
			setQuestionsText("");
			toast.success("Screening campaign created! Share the invite link with candidates.");
		} catch (err) {
			toast.error(getApiErrorMessage(err, "Could not create screening campaign."));
		} finally {
			setCreating(false);
		}
	};

	const handleCopyInvite = (inviteToken) => {
		const url = `${window.location.origin}/screen/${inviteToken}`;
		if (navigator.clipboard && navigator.clipboard.writeText) {
			navigator.clipboard.writeText(url);
			toast.success("Candidate invite link copied!");
		} else {
			toast.info(url);
		}
	};

	const handleStatusChange = async (campaignId, status) => {
		try {
			const data = await updateScreeningCampaign(campaignId, { status }, token);
			setCampaigns((prev) =>
				prev.map((c) => (c._id === campaignId ? data.campaign : c))
			);
			toast.success(`Campaign marked as ${status}.`);
		} catch (err) {
			toast.error(getApiErrorMessage(err, "Could not update campaign status."));
		}
	};

	if (loading) return <Spinner />;

	if (paywallError) {
		return (
			<div className='interview-page'>
				<div className='site-container'>
					<div className='interview-paywall-card'>
						<div className='interview-paywall-icon' aria-hidden='true'>
							<FaLock />
						</div>
						<h2>Business AI Screening Agent (Enterprise)</h2>
						<p>{paywallError}</p>
						<div className='hub-card-actions hub-card-actions-row' style={{ justifyContent: "center" }}>
							<Link to='/subscription' className='ui-btn ui-btn-primary'>
								<span>Upgrade to Enterprise ($25.99/mo)</span>
								<FaArrowRight aria-hidden='true' />
							</Link>
							<Link to='/interviews' className='ui-btn ui-btn-secondary'>
								Try Applicant Practice Instead
							</Link>
						</div>
					</div>
				</div>
			</div>
		);
	}

	return (
		<div className='interview-page'>
			<div className='site-container'>
				<div className='interview-header-row'>
					<div>
						<div className='section-eyebrow'>Enterprise Recruiting</div>
						<h1 className='section-title'>Business AI Screening Agent</h1>
						<p className='section-subtitle' style={{ margin: 0 }}>
							Create structured first-round voice screenings, send shareable candidate invite
							links, and review automated scorecards &amp; transcripts.
						</p>
					</div>
					<div style={{ display: "flex", gap: "0.75rem", alignItems: "center", flexWrap: "wrap" }}>
						{usage && (
							<div className='interview-usage-pill'>
								<FaUsers aria-hidden='true' />
								<span>
									{usage.usedThisMonth} / {usage.monthlyLimit} screenings this month
								</span>
							</div>
						)}
						<button
							type='button'
							className='ui-btn ui-btn-primary'
							onClick={() => setShowCreateForm((v) => !v)}>
							<FaPlus aria-hidden='true' />
							<span>{showCreateForm ? "Cancel" : "New Screening Role"}</span>
						</button>
					</div>
				</div>

				{showCreateForm && (
					<form
						className='interview-card'
						style={{ marginBottom: "2rem" }}
						onSubmit={handleCreateCampaign}>
						<h2 style={{ marginTop: 0 }}>Create a Screening Campaign</h2>
						<div className='interview-grid-2'>
							<div className='ui-field'>
								<label htmlFor='scCompany' className='ui-label'>
									Company Name *
								</label>
								<input
									id='scCompany'
									type='text'
									className='ui-input'
									value={companyName}
									onChange={(e) => setCompanyName(e.target.value)}
									placeholder='Your company name'
									required
								/>
							</div>
							<div className='ui-field'>
								<label htmlFor='scRole' className='ui-label'>
									Role Title *
								</label>
								<input
									id='scRole'
									type='text'
									className='ui-input'
									value={roleTitle}
									onChange={(e) => setRoleTitle(e.target.value)}
									placeholder='e.g. Senior Account Executive'
									required
								/>
							</div>
						</div>

						<div className='ui-field' style={{ marginTop: "1rem" }}>
							<label htmlFor='scJd' className='ui-label'>
								Job Description *
							</label>
							<textarea
								id='scJd'
								className='ui-input'
								rows={4}
								value={jobDescription}
								onChange={(e) => setJobDescription(e.target.value)}
								placeholder='Key responsibilities, skills, and context for this role…'
								required
							/>
						</div>

						<div className='ui-field' style={{ marginTop: "1rem" }}>
							<label htmlFor='scMustHaves' className='ui-label'>
								Must-Have Qualifications (one per line)
							</label>
							<textarea
								id='scMustHaves'
								className='ui-input'
								rows={3}
								value={mustHavesText}
								onChange={(e) => setMustHavesText(e.target.value)}
								placeholder={"3+ years managing commercial lending portfolios\nActive bar license or CPA"}
							/>
						</div>

						<div className='ui-field' style={{ marginTop: "1rem" }}>
							<div
								style={{
									display: "flex",
									justifyContent: "space-between",
									alignItems: "center",
									marginBottom: "0.35rem",
									gap: "0.5rem",
									flexWrap: "wrap",
								}}>
								<label htmlFor='scQuestions' className='ui-label' style={{ margin: 0 }}>
									Screening Questions (3–6, one per line — or auto-generate)
								</label>
								<button
									type='button'
									className='ui-btn ui-btn-ghost ui-btn-sm'
									onClick={handleSuggestQuestions}
									disabled={suggesting}>
									<FaMagic aria-hidden='true' />
									<span>{suggesting ? "Generating…" : "Generate with AI"}</span>
								</button>
							</div>
							<textarea
								id='scQuestions'
								className='ui-input'
								rows={4}
								value={questionsText}
								onChange={(e) => setQuestionsText(e.target.value)}
								placeholder='Leave blank to auto-generate 4–5 tailored questions on save…'
							/>
						</div>

						<div className='interview-grid-2' style={{ marginTop: "1rem" }}>
							<div className='ui-field'>
								<label htmlFor='scMax' className='ui-label'>
									Max Candidates Cap (1–100)
								</label>
								<input
									id='scMax'
									type='number'
									min={1}
									max={100}
									className='ui-input'
									value={maxCandidates}
									onChange={(e) => setMaxCandidates(e.target.value)}
								/>
							</div>
							<div className='ui-field'>
								<label htmlFor='scPass' className='ui-label'>
									Target Pass Score (0–100)
								</label>
								<input
									id='scPass'
									type='number'
									min={0}
									max={100}
									className='ui-input'
									value={passScoreThreshold}
									onChange={(e) => setPassScoreThreshold(e.target.value)}
								/>
							</div>
						</div>

						<div style={{ marginTop: "1.5rem" }}>
							<button type='submit' className='ui-btn ui-btn-primary' disabled={creating}>
								<span>{creating ? "Creating Campaign…" : "Create Screening Campaign"}</span>
							</button>
						</div>
					</form>
				)}

				<div className='interview-list-stack'>
					{campaigns.length === 0 ? (
						<div className='interview-card' style={{ textAlign: "center" }}>
							<p style={{ color: "var(--color-text-secondary)" }}>
								No screening campaigns yet. Create your first role to get a shareable candidate
								interview link.
							</p>
							<button
								type='button'
								className='ui-btn ui-btn-primary'
								onClick={() => setShowCreateForm(true)}>
								<FaPlus aria-hidden='true' />
								<span>Create First Screening Role</span>
							</button>
						</div>
					) : (
						campaigns.map((c) => {
							const inviteUrl = `${window.location.origin}/screen/${c.inviteToken}`;
							return (
								<div key={c._id} className='interview-card'>
									<div
										style={{
											display: "flex",
											justifyContent: "space-between",
											alignItems: "flex-start",
											gap: "1rem",
											flexWrap: "wrap",
											marginBottom: "0.75rem",
										}}>
										<div>
											<div style={{ display: "flex", alignItems: "center", gap: "0.6rem", flexWrap: "wrap" }}>
												<h2 style={{ margin: 0, fontSize: "1.2rem" }}>
													{c.roleTitle} — {c.companyName}
												</h2>
												<span className={`rec-badge status-${c.status}`}>
													{c.status.toUpperCase()}
												</span>
											</div>
											<div className='interview-list-meta'>
												<span>
													Candidates: {c.completedCount || 0} / {c.maxCandidates}
												</span>
												<span>• {(c.questions || []).length} questions</span>
												<span>• Target score: {c.passScoreThreshold}/100</span>
											</div>
										</div>
										<div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
											{c.status === "active" ? (
												<button
													type='button'
													className='ui-btn ui-btn-ghost ui-btn-sm'
													onClick={() => handleStatusChange(c._id, "paused")}>
													<FaPause aria-hidden='true' />
													<span>Pause</span>
												</button>
											) : c.status === "paused" ? (
												<button
													type='button'
													className='ui-btn ui-btn-ghost ui-btn-sm'
													onClick={() => handleStatusChange(c._id, "active")}>
													<FaPlay aria-hidden='true' />
													<span>Resume</span>
												</button>
											) : null}
											{c.status !== "closed" && (
												<button
													type='button'
													className='ui-btn ui-btn-ghost ui-btn-sm'
													onClick={() => handleStatusChange(c._id, "closed")}>
													<FaTimesCircle aria-hidden='true' />
													<span>Close</span>
												</button>
											)}
											<Link
												to={`/screening/${c._id}`}
												className='ui-btn ui-btn-primary ui-btn-sm'>
												<span>Review Candidates</span>
												<FaArrowRight aria-hidden='true' />
											</Link>
										</div>
									</div>

									<div className='invite-link-bar'>
										<span className='invite-link-url'>{inviteUrl}</span>
										<button
											type='button'
											className='ui-btn ui-btn-secondary ui-btn-sm'
											onClick={() => handleCopyInvite(c.inviteToken)}>
											<FaCopy aria-hidden='true' />
											<span>Copy Invite Link</span>
										</button>
									</div>
								</div>
							);
						})
					)}
				</div>
			</div>
		</div>
	);
}

export default ScreeningDashboard;
