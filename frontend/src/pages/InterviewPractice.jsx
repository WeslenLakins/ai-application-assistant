import React, { useEffect, useState, useCallback } from "react";
import { Link } from "react-router-dom";
import { useSelector, useDispatch } from "react-redux";
import { toast } from "react-toastify";
import {
	FaMicrophone,
	FaLock,
	FaPlus,
	FaHistory,
	FaTrash,
	FaCheckCircle,
	FaArrowRight,
	FaKeyboard,
	FaChevronDown,
	FaChevronUp,
} from "react-icons/fa";
import { getJobs } from "../features/jobs/jobSlice";
import VoiceInterviewRoom from "../components/VoiceInterviewRoom";
import Spinner from "../components/Spinner";
import { getApiErrorMessage } from "../utils/apiError";
import {
	listPracticeSessions,
	createPracticeSession,
	getPracticeSession,
	deletePracticeSession,
	createPracticeRealtimeSession,
	sendPracticeTextTurn,
	completePracticeSession,
} from "../utils/interviewService";
import "../styles/interviews.css";

const INTERVIEW_TYPES = [
	{ value: "behavioral", label: "Behavioral (STAR)" },
	{ value: "technical", label: "Technical / Role-Specific" },
	{ value: "hiring_manager", label: "Hiring Manager Screen" },
	{ value: "case", label: "Case / Situational" },
];

const DIFFICULTIES = [
	{ value: "entry", label: "Entry-Level / Early Career" },
	{ value: "mid", label: "Mid-Level" },
	{ value: "senior", label: "Senior / Lead" },
	{ value: "executive", label: "Director / Executive" },
];

function InterviewPractice() {
	const dispatch = useDispatch();
	const { user } = useSelector((state) => state.auth);
	const { jobs } = useSelector((state) => state.jobs);
	const token = user && user.token;

	const [loading, setLoading] = useState(true);
	const [paywallError, setPaywallError] = useState(null);
	const [sessions, setSessions] = useState([]);
	const [usage, setUsage] = useState(null);
	const [activeTab, setActiveTab] = useState("new"); // "new" | "history"

	// Setup form state
	const [selectedJobId, setSelectedJobId] = useState("");
	const [company, setCompany] = useState("");
	const [roleTitle, setRoleTitle] = useState("");
	const [interviewType, setInterviewType] = useState("behavioral");
	const [difficulty, setDifficulty] = useState("mid");
	const [jobDescription, setJobDescription] = useState("");
	const [resumeContext, setResumeContext] = useState("");
	const [creating, setCreating] = useState(false);

	// Active session state: null | { session, stage: "plan" | "live" | "scorecard", startMode }
	const [activeSession, setActiveSession] = useState(null);
	const [showTranscript, setShowTranscript] = useState(false);

	const loadSessions = useCallback(async () => {
		if (!token) return;
		setLoading(true);
		setPaywallError(null);
		try {
			const data = await listPracticeSessions(token);
			setSessions(data.sessions || []);
			setUsage(data.usage || null);
		} catch (err) {
			if (err && err.response && err.response.status === 402) {
				setPaywallError(
					err.response.data?.message ||
						"AI Interview Practice requires an active Individual ($6.99/mo) or Enterprise ($25.99/mo) subscription."
				);
			} else {
				toast.error(getApiErrorMessage(err, "Failed to load practice interviews."));
			}
		} finally {
			setLoading(false);
		}
	}, [token]);

	useEffect(() => {
		loadSessions();
		if (token && (!jobs || jobs.length === 0)) {
			dispatch(getJobs());
		}
	}, [dispatch, loadSessions, token, jobs]);

	const handleSavedJobChange = (e) => {
		const id = e.target.value;
		setSelectedJobId(id);
		if (!id) return;
		const job = (jobs || []).find((j) => j._id === id);
		if (job) {
			if (job.company) setCompany(job.company);
			if (job.jobTitle) setRoleTitle(job.jobTitle);
			if (job.jobDescription) setJobDescription(job.jobDescription);
			if (job.resume) setResumeContext(job.resume);
		}
	};

	const handleCreatePlan = async (e) => {
		e.preventDefault();
		if (!company.trim() || !roleTitle.trim()) {
			toast.error("Please enter both a company name and role title.");
			return;
		}
		setCreating(true);
		try {
			const data = await createPracticeSession(
				{
					company: company.trim(),
					roleTitle: roleTitle.trim(),
					jobDescription: jobDescription.trim(),
					resumeContext: resumeContext.trim(),
					sourceJobId: selectedJobId || null,
					interviewType,
					difficulty,
					mode: "voice",
				},
				token
			);
			setActiveSession({
				session: data.session,
				maxDurationSeconds: data.maxDurationSeconds || 720,
				stage: "plan",
				startMode: "voice",
			});
			loadSessions();
		} catch (err) {
			if (err?.response?.status === 402) {
				setPaywallError(err.response.data?.message);
			} else {
				toast.error(getApiErrorMessage(err, "Could not generate interview plan."));
			}
		} finally {
			setCreating(false);
		}
	};

	const handleOpenPastSession = async (id) => {
		try {
			const data = await getPracticeSession(id, token);
			const s = data.session;
			setShowTranscript(false);
			setActiveSession({
				session: s,
				maxDurationSeconds: data.maxDurationSeconds || 720,
				stage: s.status === "completed" ? "scorecard" : "plan",
				startMode: "voice",
			});
		} catch (err) {
			toast.error(getApiErrorMessage(err, "Could not load session details."));
		}
	};

	const handleDeleteSession = async (id) => {
		try {
			await deletePracticeSession(id, token);
			setSessions((prev) => prev.filter((s) => s._id !== id));
			toast.success("Practice session deleted.");
		} catch (err) {
			toast.error(getApiErrorMessage(err, "Could not delete session."));
		}
	};

	if (loading) {
		return <Spinner />;
	}

	if (paywallError) {
		return (
			<div className='interview-page'>
				<div className='site-container'>
					<div className='interview-paywall-card'>
						<div className='interview-paywall-icon' aria-hidden='true'>
							<FaLock />
						</div>
						<h2>Unlock Live Voice AI Interview Practice</h2>
						<p>{paywallError}</p>
						<div className='hub-card-actions hub-card-actions-row' style={{ justifyContent: "center" }}>
							<Link to='/subscription' className='ui-btn ui-btn-primary'>
								<span>View Subscription Plans</span>
								<FaArrowRight aria-hidden='true' />
							</Link>
							<Link to='/dashboard' className='ui-btn ui-btn-secondary'>
								Back to Dashboard
							</Link>
						</div>
					</div>
				</div>
			</div>
		);
	}

	// Render active session stages: plan preview -> live voice room -> scorecard
	if (activeSession) {
		const { session, stage, maxDurationSeconds, startMode } = activeSession;

		if (stage === "live") {
			return (
				<div className='interview-page'>
					<div className='site-container'>
						<VoiceInterviewRoom
							title={`${session.roleTitle} at ${session.company}`}
							subtitle={`${session.interviewType.replace("_", " ")} • ${session.difficulty} level`}
							badgeText='AI Mock Interview'
							maxDurationSeconds={maxDurationSeconds}
							submitLabel='End & Generate Scorecard'
							initialMode={startMode}
							onMintRealtimeSession={() =>
								createPracticeRealtimeSession(session._id, token)
							}
							onTextTurn={(payload) =>
								sendPracticeTextTurn(session._id, payload, token)
							}
							onComplete={async (payload) => {
								const res = await completePracticeSession(session._id, payload, token);
								setShowTranscript(false);
								setActiveSession({
									session: res.session,
									maxDurationSeconds,
									stage: "scorecard",
									startMode: payload.mode,
								});
								loadSessions();
							}}
						/>
					</div>
				</div>
			);
		}

		if (stage === "scorecard") {
			const sc = session.scorecard || {};
			const cats = sc.categoryScores || {};
			return (
				<div className='interview-page'>
					<div className='site-container'>
						<div className='interview-header-row'>
							<div>
								<div className='section-eyebrow'>Interview Scorecard</div>
								<h1 className='section-title'>
									{session.roleTitle} at {session.company}
								</h1>
							</div>
							<button
								type='button'
								className='ui-btn ui-btn-secondary'
								onClick={() => setActiveSession(null)}>
								Back to Practice Hub
							</button>
						</div>

						<div className='interview-card'>
							<div className='scorecard-hero'>
								<div className='score-ring'>
									<span className='score-ring-value'>{sc.overallScore ?? 0}</span>
									<span className='score-ring-label'>/ 100</span>
								</div>
								<div style={{ flex: 1, minWidth: 240 }}>
									<h2 style={{ margin: "0 0 0.5rem" }}>Performance Summary</h2>
									<p style={{ margin: 0, color: "var(--color-text-secondary)", lineHeight: 1.6 }}>
										{sc.summary || "Your practice interview has been evaluated."}
									</p>
								</div>
							</div>

							<div className='category-bars'>
								{[
									{ label: "Role Fit", value: cats.roleFit ?? 0 },
									{ label: "Communication", value: cats.communication ?? 0 },
									{ label: "Specificity & STAR", value: cats.specificity ?? 0 },
									{ label: "Company Alignment", value: cats.companyAlignment ?? 0 },
								].map((c) => (
									<div key={c.label} className='category-bar-item'>
										<div className='category-bar-top'>
											<span>{c.label}</span>
											<span>{c.value}/100</span>
										</div>
										<div className='category-bar-track'>
											<div
												className='category-bar-fill'
												style={{ width: `${Math.max(0, Math.min(100, c.value))}%` }}
											/>
										</div>
									</div>
								))}
							</div>

							<div className='interview-grid-2' style={{ marginBottom: "1.5rem" }}>
								<div className='category-bar-item'>
									<h3 style={{ marginTop: 0 }}>Top Strengths</h3>
									<ul style={{ margin: 0, paddingLeft: "1.2rem", lineHeight: 1.6 }}>
										{(sc.strengths || []).length > 0 ? (
											sc.strengths.map((s, i) => <li key={i}>{s}</li>)
										) : (
											<li>Complete more answers to unlock detailed strengths.</li>
										)}
									</ul>
								</div>
								<div className='category-bar-item'>
									<h3 style={{ marginTop: 0 }}>Concrete Improvements</h3>
									<ul style={{ margin: 0, paddingLeft: "1.2rem", lineHeight: 1.6 }}>
										{(sc.improvements || []).length > 0 ? (
											sc.improvements.map((s, i) => <li key={i}>{s}</li>)
										) : (
											<li>Keep practicing with metrics-driven STAR stories.</li>
										)}
									</ul>
								</div>
							</div>

							{(sc.questionFeedback || []).length > 0 && (
								<div style={{ marginBottom: "1.5rem" }}>
									<h3>Question-by-Question Feedback</h3>
									<div className='interview-list-stack'>
										{sc.questionFeedback.map((qf, idx) => (
											<div key={idx} className='category-bar-item'>
												<div className='category-bar-top'>
													<span>{qf.question}</span>
													<span className='rec-badge rec-advance'>{qf.score}/100</span>
												</div>
												<p style={{ margin: "0.25rem 0", fontSize: "0.9rem" }}>{qf.assessment}</p>
												{qf.tip && (
													<p style={{ margin: 0, fontSize: "0.85rem", color: "var(--color-accent)" }}>
														Tip: {qf.tip}
													</p>
												)}
											</div>
										))}
									</div>
								</div>
							)}

							<button
								type='button'
								className='ui-btn ui-btn-ghost'
								onClick={() => setShowTranscript((v) => !v)}>
								{showTranscript ? <FaChevronUp aria-hidden='true' /> : <FaChevronDown aria-hidden='true' />}
								<span>{showTranscript ? "Hide Full Transcript" : "View Full Transcript"}</span>
							</button>

							{showTranscript && (
								<div className='voice-transcript-box' style={{ marginTop: "1rem" }}>
									<div className='voice-transcript-feed'>
										{(session.transcript || []).length === 0 ? (
											<p className='voice-transcript-empty'>No transcript turns recorded.</p>
										) : (
											session.transcript.map((turn, idx) => (
												<div
													key={idx}
													className={`transcript-bubble ${
														turn.speaker === "candidate" ? "is-candidate" : "is-interviewer"
													}`}>
													<div className='transcript-speaker'>
														{turn.speaker === "candidate" ? "You" : "AI Interviewer"}
													</div>
													<div className='transcript-text'>{turn.text}</div>
												</div>
											))
										)}
									</div>
								</div>
							)}
						</div>
					</div>
				</div>
			);
		}

		// stage === "plan"
		return (
			<div className='interview-page'>
				<div className='site-container'>
					<div className='interview-header-row'>
						<div>
							<div className='section-eyebrow'>Tailored Interview Ready</div>
							<h1 className='section-title'>
								{session.roleTitle} at {session.company}
							</h1>
						</div>
						<button
							type='button'
							className='ui-btn ui-btn-secondary'
							onClick={() => setActiveSession(null)}>
							Back
						</button>
					</div>

					<div className='interview-card'>
						<p style={{ marginTop: 0, color: "var(--color-text-secondary)", lineHeight: 1.6 }}>
							{session.companyContext}
						</p>
						<h3 style={{ marginBottom: "0.75rem" }}>
							Tailored Questions Likely for This Role ({(session.plannedQuestions || []).length})
						</h3>
						<div className='interview-list-stack' style={{ marginBottom: "1.5rem" }}>
							{(session.plannedQuestions || []).map((q, idx) => (
								<div key={idx} className='category-bar-item'>
									<div style={{ fontWeight: 600 }}>
										{idx + 1}. {q.question}
									</div>
									{q.focusArea && (
										<div style={{ fontSize: "0.8rem", color: "var(--color-text-muted)", marginTop: 4 }}>
											Focus: {q.focusArea}
										</div>
									)}
								</div>
							))}
						</div>

						<div className='voice-controls' style={{ justifyContent: "flex-start" }}>
							<button
								type='button'
								className='ui-btn ui-btn-primary'
								onClick={() =>
									setActiveSession((prev) => ({
										...prev,
										stage: "live",
										startMode: "voice",
									}))
								}>
								<FaMicrophone aria-hidden='true' />
								<span>Start Live Voice Interview</span>
							</button>
							<button
								type='button'
								className='ui-btn ui-btn-secondary'
								onClick={() =>
									setActiveSession((prev) => ({
										...prev,
										stage: "live",
										startMode: "text",
									}))
								}>
								<FaKeyboard aria-hidden='true' />
								<span>Start in Text Mode</span>
							</button>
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
						<div className='section-eyebrow'>AI Interview Practice</div>
						<h1 className='section-title'>Practice Live Voice Interviews</h1>
						<p className='section-subtitle' style={{ margin: 0 }}>
							Generate company- and role-specific questions, practice live with a voice AI
							interviewer, and get a detailed scorecard.
						</p>
					</div>
					{usage && (
						<div className='interview-usage-pill'>
							<FaCheckCircle aria-hidden='true' />
							<span>
								{usage.usedThisMonth} / {usage.monthlyLimit} sessions this month
							</span>
						</div>
					)}
				</div>

				<div className='interview-tabs' role='tablist'>
					<button
						type='button'
						role='tab'
						aria-selected={activeTab === "new"}
						className={`interview-tab-btn ${activeTab === "new" ? "is-active" : ""}`}
						onClick={() => setActiveTab("new")}>
						<FaPlus aria-hidden='true' style={{ marginRight: 6 }} />
						New Practice Session
					</button>
					<button
						type='button'
						role='tab'
						aria-selected={activeTab === "history"}
						className={`interview-tab-btn ${activeTab === "history" ? "is-active" : ""}`}
						onClick={() => setActiveTab("history")}>
						<FaHistory aria-hidden='true' style={{ marginRight: 6 }} />
						Past Sessions ({sessions.length})
					</button>
				</div>

				{activeTab === "new" ? (
					<form className='interview-card' onSubmit={handleCreatePlan}>
						{jobs && jobs.length > 0 && (
							<div className='ui-field' style={{ marginBottom: "1rem" }}>
								<label htmlFor='savedJobSelect' className='ui-label'>
									Prefill from a Saved Cover Letter Job (optional)
								</label>
								<select
									id='savedJobSelect'
									className='ui-input'
									value={selectedJobId}
									onChange={handleSavedJobChange}>
									<option value=''>— Enter details manually —</option>
									{jobs.map((j) => (
										<option key={j._id} value={j._id}>
											{j.jobTitle} at {j.company}
										</option>
									))}
								</select>
							</div>
						)}

						<div className='interview-grid-2'>
							<div className='ui-field'>
								<label htmlFor='practiceCompany' className='ui-label'>
									Company Name *
								</label>
								<input
									id='practiceCompany'
									type='text'
									className='ui-input'
									value={company}
									onChange={(e) => setCompany(e.target.value)}
									placeholder='e.g. Stripe, Deloitte, Hospital Systems'
									required
								/>
							</div>
							<div className='ui-field'>
								<label htmlFor='practiceRole' className='ui-label'>
									Role / Job Title *
								</label>
								<input
									id='practiceRole'
									type='text'
									className='ui-input'
									value={roleTitle}
									onChange={(e) => setRoleTitle(e.target.value)}
									placeholder='e.g. Product Manager, Staff Accountant'
									required
								/>
							</div>
						</div>

						<div className='interview-grid-2' style={{ marginTop: "1rem" }}>
							<div className='ui-field'>
								<label htmlFor='practiceType' className='ui-label'>
									Interview Type
								</label>
								<select
									id='practiceType'
									className='ui-input'
									value={interviewType}
									onChange={(e) => setInterviewType(e.target.value)}>
									{INTERVIEW_TYPES.map((t) => (
										<option key={t.value} value={t.value}>
											{t.label}
										</option>
									))}
								</select>
							</div>
							<div className='ui-field'>
								<label htmlFor='practiceDifficulty' className='ui-label'>
									Seniority / Difficulty
								</label>
								<select
									id='practiceDifficulty'
									className='ui-input'
									value={difficulty}
									onChange={(e) => setDifficulty(e.target.value)}>
									{DIFFICULTIES.map((d) => (
										<option key={d.value} value={d.value}>
											{d.label}
										</option>
									))}
								</select>
							</div>
						</div>

						<div className='ui-field' style={{ marginTop: "1rem" }}>
							<label htmlFor='practiceJd' className='ui-label'>
								Job Description (optional, improves question accuracy)
							</label>
							<textarea
								id='practiceJd'
								className='ui-input'
								rows={4}
								value={jobDescription}
								onChange={(e) => setJobDescription(e.target.value)}
								placeholder='Paste the job description or key responsibilities…'
							/>
						</div>

						<div className='ui-field' style={{ marginTop: "1rem" }}>
							<label htmlFor='practiceResume' className='ui-label'>
								Resume / Background Summary (optional)
							</label>
							<textarea
								id='practiceResume'
								className='ui-input'
								rows={3}
								value={resumeContext}
								onChange={(e) => setResumeContext(e.target.value)}
								placeholder='Paste key experience bullets so follow-up questions feel realistic…'
							/>
						</div>

						<div style={{ marginTop: "1.5rem" }}>
							<button
								type='submit'
								className='ui-btn ui-btn-primary'
								disabled={creating}>
								<FaMicrophone aria-hidden='true' />
								<span>{creating ? "Building Tailored Interview…" : "Generate Tailored Interview Plan"}</span>
							</button>
						</div>
					</form>
				) : (
					<div className='interview-list-stack'>
						{sessions.length === 0 ? (
							<div className='interview-card' style={{ textAlign: "center" }}>
								<p style={{ color: "var(--color-text-secondary)" }}>
									You haven&apos;t completed any practice interviews yet.
								</p>
								<button
									type='button'
									className='ui-btn ui-btn-primary'
									onClick={() => setActiveTab("new")}>
									Start Your First Practice Interview
								</button>
							</div>
						) : (
							sessions.map((s) => (
								<div key={s._id} className='interview-list-row'>
									<div>
										<div style={{ fontWeight: 700, fontSize: "1.05rem" }}>
											{s.roleTitle} — {s.company}
										</div>
										<div className='interview-list-meta'>
											<span>{s.interviewType.replace("_", " ")}</span>
											<span>• {s.difficulty}</span>
											<span>• {new Date(s.createdAt).toLocaleDateString()}</span>
											{s.status === "completed" && s.scorecard?.overallScore !== undefined && (
												<span className='rec-badge rec-advance'>
													Score: {s.scorecard.overallScore}/100
												</span>
											)}
										</div>
									</div>
									<div className='hub-card-actions-row' style={{ display: "flex", gap: "0.5rem" }}>
										<button
											type='button'
											className='ui-btn ui-btn-secondary ui-btn-sm'
											onClick={() => handleOpenPastSession(s._id)}>
											{s.status === "completed" ? "View Scorecard" : "Resume"}
										</button>
										<button
											type='button'
											className='ui-btn ui-btn-ghost ui-btn-sm'
											aria-label='Delete session'
											onClick={() => handleDeleteSession(s._id)}>
											<FaTrash aria-hidden='true' />
										</button>
									</div>
								</div>
							))
						)}
					</div>
				)}
			</div>
		</div>
	);
}

export default InterviewPractice;
