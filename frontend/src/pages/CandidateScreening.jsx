import React, { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { toast } from "react-toastify";
import { FaMicrophone, FaKeyboard, FaCheckCircle, FaClock } from "react-icons/fa";
import VoiceInterviewRoom from "../components/VoiceInterviewRoom";
import Spinner from "../components/Spinner";
import { getApiErrorMessage } from "../utils/apiError";
import {
	getPublicScreeningCampaign,
	startPublicScreeningSession,
	createPublicScreeningRealtimeSession,
	sendPublicScreeningTextTurn,
	completePublicScreeningSession,
} from "../utils/interviewService";
import "../styles/interviews.css";

function CandidateScreening() {
	const { token: inviteToken } = useParams();

	const [loading, setLoading] = useState(true);
	const [campaignInfo, setCampaignInfo] = useState(null);
	const [loadError, setLoadError] = useState("");

	// Candidate intake form
	const [candidateName, setCandidateName] = useState("");
	const [candidateEmail, setCandidateEmail] = useState("");
	const [resumeNotes, setResumeNotes] = useState("");
	const [consentAccepted, setConsentAccepted] = useState(false);
	const [starting, setStarting] = useState(false);

	// Active candidate session
	const [sessionInfo, setSessionInfo] = useState(null);
	const [completion, setCompletion] = useState(null);

	useEffect(() => {
		let active = true;
		(async () => {
			try {
				const data = await getPublicScreeningCampaign(inviteToken);
				if (active) setCampaignInfo(data);
			} catch (err) {
				if (active) {
					setLoadError(
						getApiErrorMessage(err, "This interview link is invalid or no longer available.")
					);
				}
			} finally {
				if (active) setLoading(false);
			}
		})();
		return () => {
			active = false;
		};
	}, [inviteToken]);

	const handleStart = async (selectedMode) => {
		if (!candidateName.trim() || !candidateEmail.trim()) {
			toast.error("Please enter your full name and email address.");
			return;
		}
		if (!consentAccepted) {
			toast.error("Please accept the AI screening interview consent to begin.");
			return;
		}
		setStarting(true);
		try {
			const data = await startPublicScreeningSession(inviteToken, {
				candidateName: candidateName.trim(),
				candidateEmail: candidateEmail.trim(),
				resumeNotes: resumeNotes.trim(),
				consentAccepted: true,
				mode: selectedMode,
			});
			setSessionInfo({ ...data, startMode: selectedMode });
		} catch (err) {
			toast.error(getApiErrorMessage(err, "Could not start screening interview."));
		} finally {
			setStarting(false);
		}
	};

	if (loading) return <Spinner />;

	if (loadError || !campaignInfo) {
		return (
			<div className='candidate-public-wrap'>
				<div className='interview-paywall-card'>
					<h2>Interview Link Unavailable</h2>
					<p>{loadError || "This screening link is no longer active."}</p>
				</div>
			</div>
		);
	}

	if (completion) {
		return (
			<div className='candidate-public-wrap'>
				<div className='interview-paywall-card'>
					<div
						className='interview-paywall-icon'
						style={{ background: "var(--color-success-soft)", color: "var(--color-success)" }}
						aria-hidden='true'>
						<FaCheckCircle />
					</div>
					<h2>Interview Submitted</h2>
					<p>{completion.message}</p>
					<p style={{ fontSize: "0.875rem", color: "var(--color-text-muted)" }}>
						You may now safely close this tab. The {completion.companyName} hiring team will
						follow up directly with next steps.
					</p>
				</div>
			</div>
		);
	}

	if (sessionInfo) {
		return (
			<div className='candidate-public-wrap'>
				<VoiceInterviewRoom
					title={`${sessionInfo.roleTitle} — ${sessionInfo.companyName}`}
					subtitle='First-Round AI Screening Interview'
					badgeText='Candidate Screening'
					maxDurationSeconds={sessionInfo.maxDurationSeconds || 600}
					submitLabel='Submit Interview'
					initialMode={sessionInfo.startMode}
					onMintRealtimeSession={() =>
						createPublicScreeningRealtimeSession(
							inviteToken,
							sessionInfo.sessionId,
							sessionInfo.sessionSecret
						)
					}
					onTextTurn={(payload) =>
						sendPublicScreeningTextTurn(
							inviteToken,
							sessionInfo.sessionId,
							sessionInfo.sessionSecret,
							payload
						)
					}
					onComplete={async (payload) => {
						const res = await completePublicScreeningSession(
							inviteToken,
							sessionInfo.sessionId,
							sessionInfo.sessionSecret,
							payload
						);
						setCompletion(res);
					}}
				/>
			</div>
		);
	}

	return (
		<div className='candidate-public-wrap'>
			<div className='interview-card'>
				<div className='section-eyebrow'>First-Round AI Screening Interview</div>
				<h1 className='section-title' style={{ marginTop: "0.5rem" }}>
					{campaignInfo.roleTitle}
				</h1>
				<p style={{ fontSize: "1.05rem", fontWeight: 600, color: "var(--color-accent)", marginTop: 0 }}>
					{campaignInfo.companyName}
				</p>

				<div className='interview-list-meta' style={{ marginBottom: "1.25rem" }}>
					<span>
						<FaClock aria-hidden='true' style={{ marginRight: 4 }} />
						Up to {Math.round((campaignInfo.maxDurationSeconds || 600) / 60)} minutes
					</span>
					<span>• {campaignInfo.questionCount || 4} structured questions</span>
					<span>• Live voice (or text fallback)</span>
				</div>

				{!campaignInfo.accepting ? (
					<div className='voice-notice-banner is-warning' role='status'>
						<span>
							{campaignInfo.unavailableReason ||
								"This screening interview is no longer accepting responses."}
						</span>
					</div>
				) : (
					<form
						onSubmit={(e) => {
							e.preventDefault();
							handleStart("voice");
						}}>
						<div className='interview-grid-2'>
							<div className='ui-field'>
								<label htmlFor='candName' className='ui-label'>
									Full Name *
								</label>
								<input
									id='candName'
									type='text'
									className='ui-input'
									value={candidateName}
									onChange={(e) => setCandidateName(e.target.value)}
									placeholder='Your full name'
									required
								/>
							</div>
							<div className='ui-field'>
								<label htmlFor='candEmail' className='ui-label'>
									Email Address *
								</label>
								<input
									id='candEmail'
									type='email'
									className='ui-input'
									value={candidateEmail}
									onChange={(e) => setCandidateEmail(e.target.value)}
									placeholder='you@example.com'
									required
								/>
							</div>
						</div>

						<div className='ui-field' style={{ marginTop: "1rem" }}>
							<label htmlFor='candNotes' className='ui-label'>
								Resume Summary or Background Notes (optional)
							</label>
							<textarea
								id='candNotes'
								className='ui-input'
								rows={3}
								value={resumeNotes}
								onChange={(e) => setResumeNotes(e.target.value)}
								placeholder='Optional highlights from your resume or LinkedIn…'
							/>
						</div>

						<label
							style={{
								display: "flex",
								alignItems: "flex-start",
								gap: "0.65rem",
								marginTop: "1.25rem",
								fontSize: "0.875rem",
								color: "var(--color-text-secondary)",
								cursor: "pointer",
							}}>
							<input
								type='checkbox'
								checked={consentAccepted}
								onChange={(e) => setConsentAccepted(e.target.checked)}
								style={{ marginTop: 3 }}
								required
							/>
							<span>
								I consent to participate in an AI-assisted first-round screening interview
								for {campaignInfo.companyName}, allow microphone access for live voice
								interaction, and understand my transcript will be shared with the hiring team.
							</span>
						</label>

						<div className='voice-controls' style={{ justifyContent: "flex-start", marginTop: "1.5rem" }}>
							<button
								type='submit'
								className='ui-btn ui-btn-primary'
								disabled={starting}>
								<FaMicrophone aria-hidden='true' />
								<span>{starting ? "Starting…" : "Begin Live Voice Screening"}</span>
							</button>
							<button
								type='button'
								className='ui-btn ui-btn-secondary'
								disabled={starting}
								onClick={() => handleStart("text")}>
								<FaKeyboard aria-hidden='true' />
								<span>Use Text Mode Instead</span>
							</button>
						</div>
					</form>
				)}
			</div>
		</div>
	);
}

export default CandidateScreening;
