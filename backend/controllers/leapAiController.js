const asyncHandler = require("express-async-handler");
const fetch = require("node-fetch");

// Log only the HTTP status or a safe error code. Never log raw errors or
// upstream messages, which may contain request URLs or credentials.
const logLeapAiError = (action, error, upstreamStatus) => {
	if (upstreamStatus && (upstreamStatus < 200 || upstreamStatus >= 300)) {
		console.error(`Leap AI ${action} failed. HTTP status:`, upstreamStatus);
	} else {
		const code = error && (error.code || error.type || error.name);
		console.error(
			`Leap AI ${action} failed. Error code:`,
			typeof code === "string" && /^[A-Za-z0-9_-]+$/.test(code)
				? code
				: "unknown"
		);
	}
};

// @desc    Run a Leap AI workflow
// @route   POST /api/leap-ai
// @access  Private
const runLeapAiWorkflow = asyncHandler(async (req, res) => {
	let upstreamStatus;

	try {
		const { workflow_id, input } = req.body;

		const response = await fetch("https://api.workflows.tryleap.ai/v1/runs", {
			method: "POST",
			headers: {
				"Content-Type": "application/json",
				"X-Api-Key": process.env.LEAPAI_API_KEY,
			},
			body: JSON.stringify({ workflow_id, input }),
		});
		upstreamStatus = response.status;

		if (!response.ok) {
			throw new Error("Failed to call Leap AI API");
		}

		const data = await response.json();

		res.json(data);
	} catch (error) {
		logLeapAiError("workflow run", error, upstreamStatus);
		res.status(502).json({
			message: "Headshot generation failed, please try again.",
		});
	}
});

// @desc    Get Leap AI workflow run details
// @route   GET /api/leap-ai/runs/:workflow_run_id
// @access  Private
const getWorkflowRunDetails = asyncHandler(async (req, res) => {
	let upstreamStatus;

	try {
		const { workflow_run_id } = req.params;

		const response = await fetch(
			`https://api.workflows.tryleap.ai/v1/runs/${workflow_run_id}`,
			{
				method: "GET",
				headers: {
					"Content-Type": "application/json",
					"X-Api-Key": process.env.LEAPAI_API_KEY,
				},
			}
		);
		upstreamStatus = response.status;

		if (!response.ok) {
			throw new Error("Failed to fetch workflow run details");
		}

		const data = await response.json();
		res.json(data);
	} catch (error) {
		logLeapAiError("workflow status", error, upstreamStatus);
		res.status(502).json({
			message: "Could not load headshot details, please try again.",
		});
	}
});

module.exports = { runLeapAiWorkflow, getWorkflowRunDetails };
