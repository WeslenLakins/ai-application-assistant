const OpenAI = require('openai');

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY, timeout: 60000, maxRetries: 1 });

const getModel = () => process.env.OPENAI_MODEL || 'gpt-6-luna';

function logError(label, status, code) {
	const safeStatus = Number.isInteger(status) ? status : null;
	let safeCode = null;
	if (typeof code === 'number' && Number.isFinite(code)) {
		safeCode = code;
	} else if (
		typeof code === 'string' &&
		/^[A-Za-z0-9_.-]{1,64}$/.test(code) &&
		!code.startsWith('sk-') &&
		!(process.env.OPENAI_API_KEY && code.includes(process.env.OPENAI_API_KEY))
	) {
		safeCode = code;
	}
	console.error(label, { status: safeStatus, code: safeCode });
}

class GenerationError extends Error {
	constructor(status, message) {
		super(message);
		this.status = status;
	}
}

function mapOpenAIError(error) {
	const status = error && error.status;
	const code = error && (error.code || error.type);

	if (error instanceof OpenAI.APIConnectionTimeoutError || status === 408 || status === 504) {
		return new GenerationError(504, 'The AI service took too long to respond. Please try again.');
	}
	if (error instanceof OpenAI.APIConnectionError) {
		return new GenerationError(503, 'The AI service is temporarily unavailable. Please try again later.');
	}
	if (code === 'context_length_exceeded' || status === 413) {
		return new GenerationError(400, 'Your input is too long. Please shorten your resume or job description and try again.');
	}
	if (status === 429) {
		if (code === 'insufficient_quota' || code === 'credit_balance_exhausted') {
			return new GenerationError(503, 'The AI service is temporarily unavailable. Please try again later.');
		}
		return new GenerationError(429, 'The AI service is receiving too many requests. Please try again in a moment.');
	}
	if (status === 401 || status === 403 || status === 404 || status === 503) {
		return new GenerationError(503, 'The AI service is temporarily unavailable. Please try again later.');
	}
	if (status === 400 && code === 'invalid_prompt') {
		return new GenerationError(400, 'The AI service could not process your input. Please review it and try again.');
	}
	return new GenerationError(502, 'Unable to generate content. Please try again later.');
}

async function generateText(prompt) {
	let completion;
	try {
		completion = await openai.chat.completions.create({
			model: getModel(),
			messages: [
				{ role: 'system', content: 'You are a helpful assistant.' },
				{ role: 'user', content: prompt },
			],
		});
	} catch (error) {
		const mapped = mapOpenAIError(error);
		let code = error && (error.code || error.type || (error.cause && error.cause.code));
		if (!code && error instanceof OpenAI.APIConnectionTimeoutError) code = 'timeout';
		if (!code && error instanceof OpenAI.APIConnectionError) code = 'connection_error';
		logError('Error in OpenAI API call:', error && error.status, code || 'unknown_error');
		throw mapped;
	}

	const choice = completion && completion.choices && completion.choices[0];
	const content = choice && choice.message && choice.message.content;
	if (typeof content !== 'string' || !content.trim()) {
		logError('Error in OpenAI API call:', 502, 'empty_response');
		throw new GenerationError(502, 'The AI service returned no content. Please try again.');
	}
	return content;
}

module.exports = { openai, getModel, generateText, GenerationError, logError };
