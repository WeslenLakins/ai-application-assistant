import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import VoiceInterviewRoom from "./VoiceInterviewRoom";

test("falls back gracefully to Text Interview Mode when WebRTC/mic is unavailable and submits transcript", async () => {
	const onMintRealtimeSession = jest.fn();
	const onTextTurn = jest
		.fn()
		.mockResolvedValueOnce({
			reply: "Welcome! Tell me about your most impactful project.",
			transcript: [
				{
					speaker: "interviewer",
					text: "Welcome! Tell me about your most impactful project.",
				},
			],
		})
		.mockResolvedValueOnce({
			reply: "Thanks for sharing! How did you measure success?",
		});
	const onComplete = jest.fn().mockResolvedValue({});

	render(
		<VoiceInterviewRoom
			title='Senior Engineer at Acme'
			maxDurationSeconds={600}
			submitLabel='End & Generate Scorecard'
			initialMode='voice'
			onMintRealtimeSession={onMintRealtimeSession}
			onTextTurn={onTextTurn}
			onComplete={onComplete}
		/>
	);

	// In jsdom, RTCPeerConnection/getUserMedia are absent -> auto-switches to Text Mode
	await waitFor(() => {
		expect(
			screen.getByText(/Welcome! Tell me about your most impactful project./i)
		).toBeTruthy();
	});
	expect(onMintRealtimeSession).not.toHaveBeenCalled();

	// Candidate types a response
	const input = screen.getByLabelText(/Type your interview answer/i);
	fireEvent.change(input, { target: { value: "I led a payments reliability overhaul." } });
	fireEvent.click(screen.getByRole("button", { name: /Send/i }));

	await waitFor(() => {
		expect(
			screen.getByText(/Thanks for sharing! How did you measure success?/i)
		).toBeTruthy();
	});

	// Candidate ends the interview
	fireEvent.click(screen.getByRole("button", { name: /End & Generate Scorecard/i }));

	await waitFor(() => {
		expect(onComplete).toHaveBeenCalledTimes(1);
	});
	const payload = onComplete.mock.calls[0][0];
	expect(payload.mode).toBe("text");
	expect(payload.transcript.length).toBe(3);
});
