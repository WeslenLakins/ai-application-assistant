import axios from "axios";

const authConfig = (token) => ({
	headers: {
		Authorization: `Bearer ${token}`,
	},
});

// ========================
// Applicant Practice API
// ========================

export async function listPracticeSessions(token) {
	const res = await axios.get("/api/interviews/practice", authConfig(token));
	return res.data;
}

export async function createPracticeSession(payload, token) {
	const res = await axios.post("/api/interviews/practice", payload, authConfig(token));
	return res.data;
}

export async function getPracticeSession(id, token) {
	const res = await axios.get(`/api/interviews/practice/${id}`, authConfig(token));
	return res.data;
}

export async function deletePracticeSession(id, token) {
	const res = await axios.delete(`/api/interviews/practice/${id}`, authConfig(token));
	return res.data;
}

export async function createPracticeRealtimeSession(id, token) {
	const res = await axios.post(
		`/api/interviews/practice/${id}/realtime-session`,
		{},
		authConfig(token)
	);
	return res.data;
}

export async function sendPracticeTextTurn(id, payload, token) {
	const res = await axios.post(
		`/api/interviews/practice/${id}/text-turn`,
		payload,
		authConfig(token)
	);
	return res.data;
}

export async function completePracticeSession(id, payload, token) {
	const res = await axios.post(
		`/api/interviews/practice/${id}/complete`,
		payload,
		authConfig(token)
	);
	return res.data;
}

// ========================
// Business Screening (Enterprise Owner)
// ========================

export async function listScreeningCampaigns(token) {
	const res = await axios.get("/api/screening/campaigns", authConfig(token));
	return res.data;
}

export async function suggestScreeningQuestions(payload, token) {
	const res = await axios.post(
		"/api/screening/campaigns/suggest-questions",
		payload,
		authConfig(token)
	);
	return res.data;
}

export async function createScreeningCampaign(payload, token) {
	const res = await axios.post("/api/screening/campaigns", payload, authConfig(token));
	return res.data;
}

export async function getScreeningCampaignDetail(campaignId, token) {
	const res = await axios.get(
		`/api/screening/campaigns/${campaignId}`,
		authConfig(token)
	);
	return res.data;
}

export async function updateScreeningCampaign(campaignId, payload, token) {
	const res = await axios.patch(
		`/api/screening/campaigns/${campaignId}`,
		payload,
		authConfig(token)
	);
	return res.data;
}

export async function deleteScreeningCampaign(campaignId, token) {
	const res = await axios.delete(
		`/api/screening/campaigns/${campaignId}`,
		authConfig(token)
	);
	return res.data;
}

// ========================
// Public Candidate Screening (Invite Token + Session Secret)
// ========================

export async function getPublicScreeningCampaign(inviteToken) {
	const res = await axios.get(`/api/screening/public/${inviteToken}`);
	return res.data;
}

export async function startPublicScreeningSession(inviteToken, payload) {
	const res = await axios.post(`/api/screening/public/${inviteToken}/start`, payload);
	return res.data;
}

export async function createPublicScreeningRealtimeSession(
	inviteToken,
	sessionId,
	sessionSecret
) {
	const res = await axios.post(
		`/api/screening/public/${inviteToken}/sessions/${sessionId}/realtime-session`,
		{},
		{ headers: { "x-screening-secret": sessionSecret } }
	);
	return res.data;
}

export async function sendPublicScreeningTextTurn(
	inviteToken,
	sessionId,
	sessionSecret,
	payload
) {
	const res = await axios.post(
		`/api/screening/public/${inviteToken}/sessions/${sessionId}/text-turn`,
		payload,
		{ headers: { "x-screening-secret": sessionSecret } }
	);
	return res.data;
}

export async function completePublicScreeningSession(
	inviteToken,
	sessionId,
	sessionSecret,
	payload
) {
	const res = await axios.post(
		`/api/screening/public/${inviteToken}/sessions/${sessionId}/complete`,
		payload,
		{ headers: { "x-screening-secret": sessionSecret } }
	);
	return res.data;
}
