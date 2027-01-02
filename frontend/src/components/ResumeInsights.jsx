import { useMemo } from "react";
import { FaCheckCircle, FaTimesCircle } from "react-icons/fa";
import { keywordMatch, resumeChecklist } from "../utils/keywordMatch";

// Keyword match and checklist for a resume against its target job description.
// Computed in the browser; no AI call is made.
function ResumeInsights({ jobDescription, resumeText }) {
	const match = useMemo(
		() => keywordMatch(jobDescription, resumeText),
		[jobDescription, resumeText]
	);
	const checklist = useMemo(() => resumeChecklist(resumeText), [resumeText]);

	if (!resumeText) return null;

	const level = match.score >= 70 ? "good" : match.score >= 40 ? "fair" : "low";

	return (
		<section className="ui-card resume-insights" aria-labelledby="resume-insights-title">
			<h2 className="ui-card-title" id="resume-insights-title">
				Job Description Match
			</h2>
			{match.total > 0 ? (
				<>
					<div className="match-meter-row">
						<div
							className={"match-meter match-meter-" + level}
							role="meter"
							aria-valuemin={0}
							aria-valuemax={100}
							aria-valuenow={match.score}
							aria-label="Share of job description keywords found in this resume">
							<div className="match-meter-fill" style={{ width: match.score + "%" }} />
						</div>
						<strong className="match-meter-score">{match.score}%</strong>
					</div>
					<p className="ui-card-desc">
						{match.matched.length} of {match.total} key terms from the job
						description appear in this resume. This is a guide to help you
						tailor your resume, not a score from an applicant tracking system.
					</p>

					{match.missing.length > 0 && (
						<div className="keyword-group">
							<h3 className="keyword-group-title">Missing keywords to consider</h3>
							<ul className="keyword-list">
								{match.missing.map((word) => (
									<li key={word} className="keyword-chip keyword-chip-missing">
										{word}
									</li>
								))}
							</ul>
							<p className="ui-field-hint">
								Only add a keyword if it truthfully describes your experience.
							</p>
						</div>
					)}

					{match.matched.length > 0 && (
						<div className="keyword-group">
							<h3 className="keyword-group-title">Keywords found</h3>
							<ul className="keyword-list">
								{match.matched.map((word) => (
									<li key={word} className="keyword-chip keyword-chip-matched">
										{word}
									</li>
								))}
							</ul>
						</div>
					)}
				</>
			) : (
				<p className="ui-card-desc">
					No job description keywords were available for this resume.
				</p>
			)}

			<div className="keyword-group">
				<h3 className="keyword-group-title">Resume checklist</h3>
				<ul className="checklist">
					{checklist.map((item) => (
						<li key={item.label} className={item.ok ? "is-ok" : "is-missing"}>
							{item.ok ? (
								<FaCheckCircle aria-hidden="true" />
							) : (
								<FaTimesCircle aria-hidden="true" />
							)}
							<span>
								{item.label}
								{item.detail ? " (" + item.detail + ")" : ""}
							</span>
							<span className="visually-hidden">{item.ok ? ": yes" : ": no"}</span>
						</li>
					))}
				</ul>
			</div>
		</section>
	);
}

export default ResumeInsights;
