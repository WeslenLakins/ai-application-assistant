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
		<section className="saved-outreach">
			<button type="button" className="btn btn-reverse" onClick={() => setOpen(!open)}>
				{open ? "Hide saved outreach drafts" : "Show saved outreach drafts"}
			</button>
			{open && (
				<div className="saved-outreach-list">
					{drafts.length === 0 ? (
						<p>No saved drafts yet.</p>
					) : (
						drafts.map((d) => (
							<article key={d._id} className="saved-outreach-card">
								<p>
									<strong>{d.subject}</strong>
								</p>
								<p>
									{PURPOSE_LABELS[d.purpose] || d.purpose}
									{d.contactName || d.contactEmail ? ` · ${d.contactName || d.contactEmail}` : ""}
									{d.company ? ` · ${d.company}` : ""}
									{d.createdAt ? ` · ${new Date(d.createdAt).toLocaleDateString()}` : ""}
								</p>
								<p className="saved-outreach-body">{d.body}</p>
								<button type="button" className="btn btn-reverse btn-sm" onClick={() => remove(d._id)}>
									Delete
								</button>
							</article>
						))
					)}
				</div>
			)}
		</section>
	);
}

export default SavedOutreachDrafts;
