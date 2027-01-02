import { useEffect, useState } from "react";
import axios from "axios";
import { toast } from "react-toastify";
import { FaCopy, FaDownload, FaEdit, FaFileAlt } from "react-icons/fa";
import {
	copyText,
	documentStats,
	downloadTextFile,
	downloadTextPdf,
	fileName,
} from "../utils/documentText";

const MAX_EDIT_CHARS = 30000;

// Shows a generated document with copy, PDF and text downloads, and optional
// inline editing that is saved through the API.
//
// props:
// - text: the document text
// - label: "cover letter" or "resume", used in messages
// - baseName: file name parts for downloads
// - saveUrl: API URL for PUT requests that save edits (omit to disable editing)
// - saveField: body field name for the edited text
// - token: auth token
// - onSaved: optional callback with the updated document after a successful save
// - pdfFont: "times" (cover letters) or "helvetica" (resumes)
// - renderText: optional custom renderer for the read-only view
function DocumentViewer({
	text,
	label,
	baseName,
	saveUrl,
	saveField,
	token,
	onSaved,
	pdfFont = "times",
	renderText,
	onTextChange,
}) {
	const [editing, setEditing] = useState(false);
	const [draft, setDraft] = useState(text || "");
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState(null);
	const [savedText, setSavedText] = useState(null);

	// After a save, show the saved text right away.
	const shown = savedText !== null ? savedText : text || "";

	useEffect(() => {
		setSavedText(null);
	}, [text]);

	useEffect(() => {
		if (!editing) setDraft(shown);
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [shown, editing]);

	const current = editing ? draft : shown;
	const dirty = editing && draft !== shown;

	useEffect(() => {
		if (onTextChange) onTextChange(current);
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [current]);

	const handleCopy = async () => {
		try {
			await copyText(current);
			toast.success("Copied to clipboard");
		} catch (err) {
			toast.error("Could not copy. Please select the text and copy it manually.");
		}
	};

	const handleSave = async () => {
		if (!draft.trim()) {
			setError("The " + label + " cannot be empty.");
			return;
		}
		setSaving(true);
		setError(null);
		try {
			const response = await axios.put(
				saveUrl,
				{ [saveField]: draft },
				{ headers: { Authorization: "Bearer " + token } }
			);
			const updatedText =
				response.data && typeof response.data[saveField] === "string"
					? response.data[saveField]
					: draft;
			setSavedText(updatedText);
			if (onSaved) onSaved(response.data);
			setEditing(false);
			toast.success("Your changes were saved");
		} catch (err) {
			const message =
				err.response && err.response.data && err.response.data.message;
			setError(message || "Could not save your changes. Please try again.");
		} finally {
			setSaving(false);
		}
	};

	const handleCancel = () => {
		setDraft(shown);
		setEditing(false);
		setError(null);
	};

	const defaultRender = (value) =>
		value
			.split("\n")
			.filter((line) => line.trim() !== "")
			.map((line, index) => <p key={index}>{line}</p>);

	return (
		<div className="doc-viewer">
			<div className="doc-toolbar doc-toolbar-top">
				<div className="doc-stats" aria-live="polite">
					{documentStats(current)}
					{dirty ? " · Unsaved changes" : ""}
				</div>
				<div className="workspace-actions">
					{saveUrl && !editing && (
						<button
							type="button"
							className="ui-btn ui-btn-secondary ui-btn-sm"
							onClick={() => setEditing(true)}>
							<FaEdit aria-hidden="true" />
							<span>Edit</span>
						</button>
					)}
					<button
						type="button"
						className="ui-btn ui-btn-secondary ui-btn-sm"
						onClick={handleCopy}>
						<FaCopy aria-hidden="true" />
						<span>Copy Text</span>
					</button>
					<button
						type="button"
						className="ui-btn ui-btn-secondary ui-btn-sm"
						onClick={() => downloadTextFile(fileName(baseName, "txt"), current)}>
						<FaFileAlt aria-hidden="true" />
						<span>Download .txt</span>
					</button>
					<button
						type="button"
						className="ui-btn ui-btn-primary ui-btn-sm"
						onClick={() =>
							downloadTextPdf(fileName(baseName, "pdf"), current, { font: pdfFont })
						}>
						<FaDownload aria-hidden="true" />
						<span>Download PDF</span>
					</button>
				</div>
			</div>

			{editing ? (
				<div className="doc-editor">
					<label className="sr-only visually-hidden" htmlFor="doc-editor-text">
						Edit {label}
					</label>
					<textarea
						id="doc-editor-text"
						className="ui-textarea doc-editor-textarea"
						value={draft}
						maxLength={MAX_EDIT_CHARS}
						onChange={(e) => setDraft(e.target.value)}
						rows={24}
						spellCheck="true"
					/>
					{error && (
						<div role="alert" className="ui-alert ui-alert-danger">
							{error}
						</div>
					)}
					<div className="workspace-actions">
						<button
							type="button"
							className="ui-btn ui-btn-primary"
							onClick={handleSave}
							disabled={saving || !dirty}>
							{saving ? "Saving..." : "Save changes"}
						</button>
						<button
							type="button"
							className="ui-btn ui-btn-secondary"
							onClick={handleCancel}
							disabled={saving}>
							Cancel
						</button>
					</div>
					<p className="ui-field-hint">
						Downloads and copies use your edited text. Save to keep your changes
						for next time.
					</p>
				</div>
			) : (
				<article className="doc-paper">
					{shown ? (renderText ? renderText(shown) : defaultRender(shown)) : null}
				</article>
			)}
		</div>
	);
}

export default DocumentViewer;
