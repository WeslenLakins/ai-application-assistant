import { useEffect, useState } from "react";
import axios from "axios";

const PURPOSE_LABELS = {
	networking: "Networking / informational chat",
	referral: "Referral request",
	followup: "Follow-up on an application",
};

function SavedOutreachDrafts({ token }) {
	const [drafts, setDrafts] = useState([]);
	const [open, setOpen] = useState(false);

	const config = { headers: { Authorization: `Bearer ${token}` } };

	const load = async () => {
		try {
			const response = await axios.get("/api/outreach", config);
			setDrafts(Array.isArray(response.data) ? response.data : []);
		} catch (err) {
			setDrafts([]);
		}
	};

	useEffect(() => {
		if (open) load();
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [open]);

	const remove = async (id) => {
		try {
			await axios.delete(`/api/outreach/${id}`, config);
			setDrafts((prev) => prev.filter((d) => d._id !== id));
		} catch (err) {
			// Leave the list unchanged if the delete fails.
		}
	};

	return (
		<section className='ui-card' style={{ marginTop: "var(--space-6)" }}>
			<div className='workspace-header workspace-header-row' style={{ marginBottom: open ? "var(--space-4)" : 0 }}>
				<div>
					<h2 className='ui-card-title'>Saved Outreach Drafts</h2>
					<p className='ui-card-desc' style={{ marginBottom: 0 }}>
						Revisit or remove outreach drafts you previously generated.
					</p>
				</div>
				<button
					type='button'
					className='ui-btn ui-btn-secondary ui-btn-sm'
					onClick={() => setOpen(!open)}>
					{open ? "Hide saved drafts" : "Show saved drafts"}
				</button>
			</div>

			{open && (
				<div className='saved-drafts-grid'>
					{drafts.length === 0 ? (
						<p className='ui-card-desc'>No saved drafts yet.</p>
					) : (
						drafts.map((d) => (
							<article key={d._id} className='saved-draft-card'>
								<div className='contact-card-head'>
									<div>
										<h3 className='contact-card-name'>{d.subject}</h3>
										<p className='contact-card-role'>
											{PURPOSE_LABELS[d.purpose] || d.purpose}
											{d.contactName || d.contactEmail
												? ` · ${d.contactName || d.contactEmail}`
												: ""}
											{d.company ? ` · ${d.company}` : ""}
											{d.createdAt
												? ` · ${new Date(d.createdAt).toLocaleDateString()}`
												: ""}
										</p>
									</div>
									<button
										type='button'
										className='ui-btn ui-btn-danger-outline ui-btn-sm'
										onClick={() => remove(d._id)}>
										Delete
									</button>
								</div>
								<p className='saved-draft-body'>{d.body}</p>
							</article>
						))
					)}
				</div>
			)}
		</section>
	);
}

export default SavedOutreachDrafts;
