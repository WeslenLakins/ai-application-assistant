const { GenerationError, logError } = require('../config/openai');

function handleDocumentError(error, req, res, next) {
	if (res.headersSent) {
		return next(error);
	}

	if (error instanceof GenerationError) {
		return res.status(error.status).json({ message: error.message });
	}

	// Existing validation and authorization checks set a 4xx status before throwing.
	if (res.statusCode >= 400 && res.statusCode < 500) {
		return res.status(res.statusCode).json({ message: error.message || 'Request failed.' });
	}

	if (error && error.type === 'entity.too.large') {
		return res.status(413).json({ message: 'Your input is too large. Please shorten it and try again.' });
	}

	if (error && (error.name === 'ValidationError' || error.name === 'CastError')) {
		logError('Document request error:', 400, error.name);
		return res.status(400).json({ message: 'Invalid document data. Please check your input and try again.' });
	}

	logError('Document request error:', 500, (error && (error.code || error.name)) || 'unknown_error');
	return res.status(500).json({ message: 'Something went wrong while processing your document. Please try again.' });
}

function withDocumentErrors(handler) {
	return function (req, res, next) {
		const forward = (error) => {
			if (error) return handleDocumentError(error, req, res, next);
			return next();
		};
		try {
			const result = handler(req, res, forward);
			if (result && typeof result.catch === 'function') {
				result.catch(forward);
			}
		} catch (error) {
			return forward(error);
		}
	};
}

function wrapController(controller) {
	return Object.fromEntries(
		Object.entries(controller).map(([name, handler]) => [name, withDocumentErrors(handler)])
	);
}

module.exports = { withDocumentErrors, wrapController };
