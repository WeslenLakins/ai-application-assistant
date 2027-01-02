import { useEffect, useState } from "react";
import axios from "axios";
import { toast } from "react-toastify";

const PURPOSES = [
	{ value: "networking", label: "Networking / informational chat" },
	{ value: "referral", label: "Referral request" },
	{ value: "followup", label: "Follow-up on an application" },
	{ value: "hiringManager", label: "Direct note to the hiring manager" },
	{ value: "checkin", label: "Follow-up on an earlier outreach email" },
];

export const PURPOSE_LABELS = Object.fromEntries(PURPOSES.map((p) => [p.value, p.label]));

// mailto: links break in some email apps when they get too long.
const MAX_MAILTO_LENGTH = 1800;

const authConfig = (token) => ({
	headers: { Authorization: `Bearer ${token}` },
});

const errorMessage = (error, fallback) =>
	(error.response && error.response.data && error.response.data.message) || fallback;

export function buildMailto(email, subject, body) {
	const to = encodeURIComponent(email || "");
	const make = (b) =>
		`mailto:${to}?subject=${encodeURIComponent(subject || "")}&body=${encodeURIComponent(b || "")}`;
	let text = body || "";
	let url = make(text);
	if (url.length <= MAX_MAILTO_LENGTH) return url;
	// Shorten the body until the link fits, then note that it was shortened.
	const suffix = "\n\n[Draft shortened. Copy the full draft from AI Application Assistant.]";
	while (text.length > 0 && make(text + suffix).length > MAX_MAILTO_LENGTH) {
		text = text.slice(0, Math.max(0, text.length - 25)).trimEnd();
	}
	url = make(text + suffix);
	return url;
}

function contactLabel(contact) {
	const name = [contact.first_name, contact.last_name].filter(Boolean).join(" ");
	return name || contact.value || "this contact";
}

function OutreachDraft({ contact, company, domain, token, onClose }) {
	const [purpose, setPurpose] = useState("networking");
	const [context, setContext] = useState("");
	const [note, setNote] = useState("");
	const [options, setOptions] = useState([]);
	const [loading, setLoading] = useState(false);
	const [error, setError] = useState(null);
	const [draft, setDraft] = useState(null);
	const [followUp, setFollowUp] = useState(null);
	const [followUpLoading, setFollowUpLoading] = useState(false);
	const [followUpError, setFollowUpError] = useState(null);

	useEffect(() => {
		let cancelled = false;
		const load = async () => {
			const results = await Promise.allSettled([
				axios.get("/api/jobs/", authConfig(token)),
				axios.get("/api/resumes/", authConfig(token)),
				axios.get("/api/scratch-resumes/", authConfig(token)),
			]);
			if (cancelled) return;
			const list = [];
			const add = (result, type, prefix) => {
				if (result.status !== "fulfilled" || !Array.isArray(result.value.data)) return;
				result.value.data.forEach((doc) => {
					list.push({
						value: `${type}:${doc._id}`,
						label: `${prefix}: ${doc.jobTitle || "Untitled"}${doc.company ? ` at ${doc.company}` : ""}`,
					});
				});
			};
			add(results[0], "job", "Cover letter");
			add(results[1], "resume", "Resume (from existing)");
			add(results[2], "scratchResume", "Resume (from scratch)");
			setOptions(list);
		};
		load();
		return () => {
			cancelled = true;
		};
	}, [token]);

	const generate = async (e) => {
		e.preventDefault();
		setLoading(true);
		setError(null);
		const [contextType, contextId] = context ? context.split(":") : ["", ""];
		try {
			const response = await axios.post(
				"/api/outreach",
				{
					purpose,
					contact: {
						email: contact.value || "",
						firstName: contact.first_name || "",
						lastName: contact.last_name || "",
						position: contact.position || "",
						department: contact.department || "",
					},
					company: company || "",
					domain: domain || "",
					note,
					contextType,
					contextId,
				},
				authConfig(token)
			);
			setDraft({ subject: response.data.subject, body: response.data.body });
			setFollowUp(null);
			setFollowUpError(null);
		} catch (err) {
			setError(errorMessage(err, "Could not generate a draft. Please try again."));
		} finally {
			setLoading(false);
		}
	};

	const copy = async () => {
		const text = `Subject: ${draft.subject}\n\n${draft.body}`;
		try {
			await navigator.clipboard.writeText(text);
			toast.success("Draft copied");
		} catch (err) {
			toast.error("Could not copy. Please select the text and copy it manually.");
		}
	};

	// Generate a short follow-up message for this contact, using the current
	// draft as context. Uses the same paywalled outreach endpoint.
	const generateFollowUp = async () => {
		setFollowUpLoading(true);
		setFollowUpError(null);
		const [contextType, contextId] = context ? context.split(":") : ["", ""];
		const excerpt = draft ? draft.body.slice(0, 600) : "";
		const followUpNote = [
			"Write a follow-up to this earlier email.",
			draft && draft.subject ? "Earlier subject: " + draft.subject : "",
			excerpt ? "Earlier email: " + excerpt : "",
			note ? "Sender note: " + note : "",
		]
			.filter(Boolean)
			.join("\n")
			.slice(0, 1000);
		try {
			const response = await axios.post(
				"/api/outreach",
				{
					purpose: "checkin",
					contact: {
						email: contact.value || "",
						firstName: contact.first_name || "",
						lastName: contact.last_name || "",
						position: contact.position || "",
						department: contact.department || "",
					},
					company: company || "",
					domain: domain || "",
					note: followUpNote,
					contextType,
					contextId,
				},
				authConfig(token)
			);
			setFollowUp({ subject: response.data.subject, body: response.data.body });
		} catch (err) {
			setFollowUpError(errorMessage(err, "Could not generate a follow-up. Please try again."));
		} finally {
			setFollowUpLoading(false);
		}
	};

	const copyFollowUp = async () => {
		try {
			await navigator.clipboard.writeText("Subject: " + followUp.subject + "\n\n" + followUp.body);
			toast.success("Follow-up copied");
		} catch (err) {
			toast.error("Could not copy. Please select the text and copy it manually.");
		}
	};

	return (
		<div className='outreach-panel'>
			<div className='outreach-panel-head'>
				<h3>Draft outreach email to {contactLabel(contact)}</h3>
				<button
					type='button'
					className='ui-btn ui-btn-ghost ui-btn-sm'
					onClick={onClose}>
					Close
				</button>
			</div>

			<form className='ui-form' onSubmit={generate}>
				<div className='ui-field'>
					<label className='ui-label' htmlFor='outreach-purpose'>
						Purpose / angle
					</label>
					<select
						id='outreach-purpose'
						className='ui-select'
						value={purpose}
						onChange={(e) => setPurpose(e.target.value)}>
						{PURPOSES.map((p) => (
							<option key={p.value} value={p.value}>
								{p.label}
							</option>
						))}
					</select>
				</div>

				<div className='ui-field'>
					<label className='ui-label' htmlFor='outreach-context'>
						Saved cover letter or resume context (optional)
					</label>
					<select
						id='outreach-context'
						className='ui-select'
						value={context}
						onChange={(e) => setContext(e.target.value)}>
						<option value=''>None</option>
						{options.map((o) => (
							<option key={o.value} value={o.value}>
								{o.label}
							</option>
						))}
					</select>
				</div>

				<div className='ui-field'>
					<label className='ui-label' htmlFor='outreach-note'>
						Note (optional)
					</label>
					<textarea
						id='outreach-note'
						className='ui-textarea'
						rows={3}
						maxLength={1000}
						placeholder="Anything you'd like the email to mention, such as how you found this contact or a role you're interested in"
						value={note}
						onChange={(e) => setNote(e.target.value)}
					/>
				</div>

				<button
					type='submit'
					className='ui-btn ui-btn-primary ui-btn-full'
					disabled={loading}>
					{loading ? "Drafting..." : draft ? "Draft again" : "Generate draft"}
				</button>
			</form>

			{error && <div className='ui-alert ui-alert-danger'>{error}</div>}

			{draft && (
				<div className='outreach-result'>
					<div className='ui-field'>
						<label className='ui-label' htmlFor='outreach-subject'>
							Subject
						</label>
						<input
							id='outreach-subject'
							type='text'
							className='ui-input'
							value={draft.subject}
							onChange={(e) => setDraft({ ...draft, subject: e.target.value })}
						/>
					</div>

					<div className='ui-field'>
						<label className='ui-label' htmlFor='outreach-body'>
							Email
						</label>
						<textarea
							id='outreach-body'
							className='ui-textarea'
							rows={6}
							value={draft.body}
							onChange={(e) => setDraft({ ...draft, body: e.target.value })}
						/>
					</div>

					<div className='workspace-actions'>
						<button type='button' className='ui-btn ui-btn-primary ui-btn-sm' onClick={copy}>
							Copy Draft
						</button>
						<a
							className='ui-btn ui-btn-secondary ui-btn-sm'
							href={buildMailto(contact.value, draft.subject, draft.body)}>
							Open in email app
						</a>
					</div>

					<p className='ui-field-hint'>
						AI Application Assistant never sends email for you. Review and edit
						the draft, then send it yourself from your own email app.
					</p>

					<div className='outreach-followup'>
						{!followUp && (
							<button
								type='button'
								className='ui-btn ui-btn-secondary ui-btn-sm'
								onClick={generateFollowUp}
								disabled={followUpLoading}>
								{followUpLoading ? "Writing follow-up..." : "Generate follow-up message"}
							</button>
						)}
						{followUpError && (
							<div role='alert' className='ui-alert ui-alert-danger'>
								{followUpError}
							</div>
						)}
						{followUp && (
							<div className='outreach-result'>
								<div className='ui-field'>
									<label className='ui-label' htmlFor='outreach-followup-subject'>
										Follow-up subject
									</label>
									<input
										id='outreach-followup-subject'
										type='text'
										className='ui-input'
										value={followUp.subject}
										onChange={(e) => setFollowUp({ ...followUp, subject: e.target.value })}
									/>
								</div>
								<div className='ui-field'>
									<label className='ui-label' htmlFor='outreach-followup-body'>
										Follow-up message
									</label>
									<textarea
										id='outreach-followup-body'
										className='ui-textarea'
										rows={5}
										value={followUp.body}
										onChange={(e) => setFollowUp({ ...followUp, body: e.target.value })}
									/>
								</div>
								<div className='workspace-actions'>
									<button type='button' className='ui-btn ui-btn-primary ui-btn-sm' onClick={copyFollowUp}>
										Copy Follow-up
									</button>
									<a
										className='ui-btn ui-btn-secondary ui-btn-sm'
										href={buildMailto(contact.value, followUp.subject, followUp.body)}>
										Open in email app
									</a>
									<button
										type='button'
										className='ui-btn ui-btn-ghost ui-btn-sm'
										onClick={generateFollowUp}
										disabled={followUpLoading}>
										{followUpLoading ? "Writing..." : "Rewrite follow-up"}
									</button>
								</div>
								<p className='ui-field-hint'>
									Send follow-ups as a reply in the same email thread when you can.
								</p>
							</div>
						)}
					</div>
				</div>
			)}
		</div>
	);
}

export default OutreachDraft;
