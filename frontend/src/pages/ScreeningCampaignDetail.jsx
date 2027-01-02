import React, { useEffect, useState, useCallback } from "react";
import { Link, useParams } from "react-router-dom";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";
import { FaArrowLeft, FaCopy, FaChevronDown, FaChevronUp } from "react-icons/fa";
import Spinner from "../components/Spinner";
import { getApiErrorMessage } from "../utils/apiError";
import { getScreeningCampaignDetail } from "../utils/interviewService";
import "../styles/interviews.css";

const REC_LABELS = {
	strong_advance: "Strong Advance",
	advance: "Advance",
	maybe: "Maybe",
	do_not_advance: "Do Not Advance",
};

function ScreeningCampaignDetail() {
	const { campaignId } = useParams();
	const { user } = useSelector((state) => state.auth);
	const token = user && user.token;

	const [loading, setLoading] = useState(true);
	const [campaign, setCampaign] = useState(null);
	const [candidates, setCandidates] = useState([]);
	const [expandedId, setExpandedId] = useState(null);

	const loadDetail = useCallback(async () => {
		if (!token || !campaignId) return;
		setLoading(true);
		try {
			const data = await getScreeningCampaignDetail(campaignId, token);
			setCampaign(data.campaign);
			setCandidates(data.candidates || []);
		} catch (err) {
			toast.error(getApiErrorMessage(err, "Could not load campaign details."));
		} finally {
			setLoading(false);
		}
	}, [campaignId, token]);

	useEffect(() => {
		loadDetail();
	}, [loadDetail]);

	if (loading) return <Spinner />;
	if (!campaign) {
		return (
			<div className='interview-page'>
				<div className='site-container'>
					<p>Campaign not found.</p>
					<Link to='/screening' className='ui-btn ui-btn-secondary'>
						Back to Screening Dashboard
					</Link>
				</div>
			</div>
		);
	}

	const inviteUrl = `${window.location.origin}/screen/${campaign.inviteToken}`;

	return (
		<div className='interview-page'>
			<div className='site-container'>
				<div style={{ marginBottom: "1rem" }}>
					<Link to='/screening' className='ui-btn ui-btn-ghost ui-btn-sm'>
						<FaArrowLeft aria-hidden='true' />
						<span>All Screening Campaigns</span>
					</Link>
				</div>

				<div className='interview-header-row'>
					<div>
						<div className='section-eyebrow'>Candidate Review</div>
						<h1 className='section-title'>
							{campaign.roleTitle} — {campaign.companyName}
						</h1>
					</div>
					<span className={`rec-badge status-${campaign.status}`}>
						{campaign.status.toUpperCase()} • {campaign.completedCount || 0} / {campaign.maxCandidates} completed
					</span>
				</div>

				<div className='invite-link-bar' style={{ marginBottom: "1.5rem" }}>
					<span className='invite-link-url'>{inviteUrl}</span>
					<button
						type='button'
						className='ui-btn ui-btn-secondary ui-btn-sm'
						onClick={() => {
							navigator.clipboard?.writeText(inviteUrl);
							toast.success("Invite link copied!");
						}}>
						<FaCopy aria-hidden='true' />
						<span>Copy Candidate Link</span>
					</button>
				</div>

				<div className='interview-list-stack'>
					{candidates.length === 0 ? (
						<div className='interview-card' style={{ textAlign: "center" }}>
							<p style={{ color: "var(--color-text-secondary)", margin: 0 }}>
								No candidates have completed this screening yet. Copy and share the invite link
								above to begin screening applicants.
							</p>
						</div>
					) : (
						candidates.map((cand) => {
							const ev = cand.evaluation || {};
							const isOpen = expandedId === cand._id;
							return (
								<div key={cand._id} className='interview-card'>
									<div
										style={{
											display: "flex",
											justifyContent: "space-between",
											alignItems: "center",
											gap: "1rem",
											flexWrap: "wrap",
										}}>
										<div>
											<div style={{ fontWeight: 700, fontSize: "1.05rem" }}>
												{cand.candidateName}
											</div>
											<div className='interview-list-meta'>
												<span>{cand.candidateEmail}</span>
												<span>• {new Date(cand.createdAt).toLocaleDateString()}</span>
												<span>• {Math.round((cand.durationSeconds || 0) / 60)} min</span>
											</div>
										</div>
										<div style={{ display: "flex", alignItems: "center", gap: "0.75rem", flexWrap: "wrap" }}>
											{ev.overallScore !== undefined && (
												<span style={{ fontWeight: 800, fontSize: "1.1rem", color: "var(--color-accent)" }}>
													{ev.overallScore}/100
												</span>
											)}
											{ev.recommendation && (
												<span className={`rec-badge rec-${ev.recommendation}`}>
													{REC_LABELS[ev.recommendation] || ev.recommendation}
												</span>
											)}
											<button
												type='button'
												className='ui-btn ui-btn-secondary ui-btn-sm'
												onClick={() => setExpandedId(isOpen ? null : cand._id)}>
												{isOpen ? <FaChevronUp aria-hidden='true' /> : <FaChevronDown aria-hidden='true' />}
												<span>{isOpen ? "Hide Review" : "Inspect"}</span>
											</button>
										</div>
									</div>

									{isOpen && (
										<div style={{ marginTop: "1.25rem", paddingTop: "1.25rem", borderTop: "1px solid var(--color-border)" }}>
											{ev.summary && (
												<p style={{ marginTop: 0, lineHeight: 1.6 }}>{ev.summary}</p>
											)}

											<div className='interview-grid-2' style={{ marginBottom: "1rem" }}>
												<div className='category-bar-item'>
													<h4 style={{ marginTop: 0 }}>Strengths</h4>
													<ul style={{ margin: 0, paddingLeft: "1.1rem" }}>
														{(ev.strengths || []).length > 0 ? (
															ev.strengths.map((s, i) => <li key={i}>{s}</li>)
														) : (
															<li>None highlighted.</li>
														)}
													</ul>
												</div>
												<div className='category-bar-item'>
													<h4 style={{ marginTop: 0 }}>Red Flags / Gaps</h4>
													<ul style={{ margin: 0, paddingLeft: "1.1rem" }}>
														{(ev.redFlags || []).length > 0 ? (
															ev.redFlags.map((r, i) => <li key={i}>{r}</li>)
														) : (
															<li>No red flags noted.</li>
														)}
													</ul>
												</div>
											</div>

											{(ev.mustHaveResults || []).length > 0 && (
												<div style={{ marginBottom: "1rem" }}>
													<h4>Must-Have Qualification Checklist</h4>
													<div className='interview-list-stack'>
														{ev.mustHaveResults.map((mh, i) => (
															<div key={i} className='category-bar-item'>
																<div className='category-bar-top'>
																	<span>{mh.requirement}</span>
																	<span className='rec-badge rec-advance'>{mh.met.toUpperCase()}</span>
																</div>
																{mh.evidence && (
																	<div style={{ fontSize: "0.85rem", color: "var(--color-text-secondary)" }}>
																		{mh.evidence}
																	</div>
																)}
															</div>
														))}
													</div>
												</div>
											)}

											<div className='voice-transcript-box'>
												<div className='voice-transcript-head'>Full Candidate Transcript</div>
												<div className='voice-transcript-feed'>
													{(cand.transcript || []).map((t, i) => (
														<div
															key={i}
															className={`transcript-bubble ${
																t.speaker === "candidate" ? "is-candidate" : "is-interviewer"
															}`}>
															<div className='transcript-speaker'>
																{t.speaker === "candidate" ? cand.candidateName : "AI Screener"}
															</div>
															<div className='transcript-text'>{t.text}</div>
														</div>
													))}
												</div>
											</div>
										</div>
									)}
								</div>
							);
						})
					)}
				</div>
			</div>
		</div>
	);
}

export default ScreeningCampaignDetail;
