const mongoose = require("mongoose");

// Maximum length of an edited cover letter or resume, in characters.
const MAX_EDIT_CHARS = 30000;

// Validate the text a user saved from the editor. Throws a 400 error when invalid.
function validateEditedText(value, res, label) {
	if (typeof value !== "string" || !value.trim()) {
		res.status(400);
		throw new Error("The " + label + " cannot be empty.");
	}
	if (value.length > MAX_EDIT_CHARS) {
		res.status(400);
		throw new Error("The " + label + " is too long. Please shorten it to " + MAX_EDIT_CHARS.toLocaleString("en-US") + " characters or fewer.");
	}
	return value.replace(/\r\n?/g, "\n");
}

// Reject malformed ids with 404 before they reach the database.
function requireValidId(req, res, label) {
	if (!mongoose.isValidObjectId(req.params.id)) {
		res.status(404);
		throw new Error(label + " not found.");
	}
}

module.exports = { validateEditedText, requireValidId, MAX_EDIT_CHARS };
