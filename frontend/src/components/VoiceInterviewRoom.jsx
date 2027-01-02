import React, { useEffect, useRef, useState, useCallback } from "react";
import {
	FaMicrophone,
	FaMicrophoneSlash,
	FaKeyboard,
	FaPaperPlane,
	FaStopCircle,
	FaVolumeUp,
	FaExclamationTriangle,
} from "react-icons/fa";
import { getApiErrorMessage } from "../utils/apiError";

function formatClock(totalSeconds) {
	const mins = Math.floor(totalSeconds / 60);
	const secs = totalSeconds % 60;
	return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function VoiceInterviewRoom({
	title,
	subtitle,
	badgeText = "Live Voice Interview",
	maxDurationSeconds = 720,
	submitLabel = "End & Generate Scorecard",
	initialMode = "voice",
	onMintRealtimeSession,
	onTextTurn,
	onComplete,
}) {
	const [mode, setMode] = useState(initialMode); // "voice" | "text"
	const [connectionState, setConnectionState] = useState("idle"); // "idle" | "connecting" | "connected" | "text" | "ending" | "error"
	const [activityState, setActivityState] = useState("idle"); // "idle" | "ai_speaking" | "listening" | "thinking"
	const [isMuted, setIsMuted] = useState(false);
	const [elapsedSeconds, setElapsedSeconds] = useState(0);
	const [transcript, setTranscript] = useState([]);
	const [streamingAiText, setStreamingAiText] = useState("");
	const [fallbackNotice, setFallbackNotice] = useState("");
	const [textInput, setTextInput] = useState("");
	const [sendingText, setSendingText] = useState(false);
	const [submitting, setSubmitting] = useState(false);

	const pcRef = useRef(null);
	const dcRef = useRef(null);
	const localStreamRef = useRef(null);
	const remoteAudioRef = useRef(null);
	const transcriptRef = useRef([]);
	const elapsedRef = useRef(0);
	const modeRef = useRef(initialMode);
	const completedRef = useRef(false);
	const transcriptEndRef = useRef(null);

	useEffect(() => {
		transcriptRef.current = transcript;
		if (transcriptEndRef.current && typeof transcriptEndRef.current.scrollIntoView === "function") {
			transcriptEndRef.current.scrollIntoView({ behavior: "smooth" });
		}
	}, [transcript, streamingAiText]);

	useEffect(() => {
		elapsedRef.current = elapsedSeconds;
	}, [elapsedSeconds]);

	useEffect(() => {
		modeRef.current = mode;
	}, [mode]);

	const teardownWebRTC = useCallback(() => {
		try {
			if (dcRef.current) {
				dcRef.current.close();
				dcRef.current = null;
			}
		} catch {}
		try {
			if (pcRef.current) {
				pcRef.current.close();
				pcRef.current = null;
			}
		} catch {}
		try {
			if (localStreamRef.current) {
				localStreamRef.current.getTracks().forEach((t) => t.stop());
				localStreamRef.current = null;
			}
		} catch {}
		if (remoteAudioRef.current) {
			remoteAudioRef.current.srcObject = null;
		}
	}, []);

	const appendTurn = useCallback((speaker, text) => {
		const cleaned = String(text || "").trim();
		if (!cleaned) return;
		setTranscript((prev) => [
			...prev,
			{ speaker, text: cleaned, timestamp: new Date().toISOString() },
		]);
	}, []);

	const handleFinish = useCallback(async () => {
		if (completedRef.current) return;
		completedRef.current = true;
		setSubmitting(true);
		setConnectionState("ending");
		teardownWebRTC();

		try {
			await onComplete({
				transcript: transcriptRef.current,
				durationSeconds: elapsedRef.current,
				mode: modeRef.current,
			});
		} catch (err) {
			completedRef.current = false;
			setSubmitting(false);
			setConnectionState(modeRef.current === "text" ? "text" : "error");
			setFallbackNotice(getApiErrorMessage(err, "Could not finalize interview. Please try clicking again."));
		}
	}, [onComplete, teardownWebRTC]);

	const activateTextFallback = useCallback(
		async (reasonMessage) => {
			teardownWebRTC();
			setMode("text");
			setConnectionState("text");
			setActivityState("thinking");
			if (reasonMessage) setFallbackNotice(reasonMessage);

			if (transcriptRef.current.length === 0) {
				try {
					setSendingText(true);
					const res = await onTextTurn({ start: true });
					if (res && Array.isArray(res.transcript)) {
						setTranscript(res.transcript);
					} else if (res && res.reply) {
						appendTurn("interviewer", res.reply);
					}
				} catch (err) {
					setFallbackNotice(
						getApiErrorMessage(err, "Unable to start text interview right now. Please try again.")
					);
				} finally {
					setSendingText(false);
					setActivityState("listening");
				}
			} else {
				setActivityState("listening");
			}
		},
		[appendTurn, onTextTurn, teardownWebRTC]
	);

	const startVoiceConnection = useCallback(async () => {
		setConnectionState("connecting");
		setActivityState("thinking");
		setFallbackNotice("");

		if (
			typeof window === "undefined" ||
			!window.RTCPeerConnection ||
			!navigator.mediaDevices ||
			!navigator.mediaDevices.getUserMedia
		) {
			await activateTextFallback(
				"Live browser voice isn't supported in this browser. Switched to Text Interview Mode so you can still complete the full interview."
			);
			return;
		}

		let stream;
		try {
			stream = await navigator.mediaDevices.getUserMedia({ audio: true });
			localStreamRef.current = stream;
		} catch {
			await activateTextFallback(
				"Microphone access was unavailable or denied. Switched to Text Interview Mode so you can continue smoothly."
			);
			return;
		}

		try {
			const realtimeConfig = await onMintRealtimeSession();
			const { clientSecret, webrtcUrl } = realtimeConfig;

			const pc = new window.RTCPeerConnection();
			pcRef.current = pc;

			pc.ontrack = (event) => {
				if (remoteAudioRef.current && event.streams && event.streams[0]) {
					remoteAudioRef.current.srcObject = event.streams[0];
				}
			};

			stream.getTracks().forEach((track) => pc.addTrack(track, stream));

			const dc = pc.createDataChannel("oai-events");
			dcRef.current = dc;

			dc.onopen = () => {
				setConnectionState("connected");
				setActivityState("ai_speaking");
				// Ask the AI interviewer to open with greeting + Question 1
				try {
					dc.send(JSON.stringify({ type: "response.create" }));
				} catch {}
			};

			dc.onmessage = (event) => {
				let msg;
				try {
					msg = JSON.parse(event.data);
				} catch {
					return;
				}
				const type = msg && msg.type;
				if (
					type === "response.audio_transcript.delta" ||
					type === "response.output_audio_transcript.delta"
				) {
					setActivityState("ai_speaking");
					if (msg.delta) {
						setStreamingAiText((prev) => prev + msg.delta);
					}
				} else if (
					type === "response.audio_transcript.done" ||
					type === "response.output_audio_transcript.done"
				) {
					const finalText = msg.transcript || "";
					setStreamingAiText("");
					if (finalText) appendTurn("interviewer", finalText);
					setActivityState("listening");
				} else if (type === "conversation.item.input_audio_transcription.completed") {
					if (msg.transcript) {
						appendTurn("candidate", msg.transcript);
					}
				} else if (type === "input_audio_buffer.speech_started") {
					setActivityState("listening");
				} else if (type === "response.created") {
					setActivityState("ai_speaking");
				} else if (type === "response.done") {
					setActivityState("listening");
				}
			};

			pc.onconnectionstatechange = () => {
				if (pc.connectionState === "failed" || pc.connectionState === "disconnected") {
					if (!completedRef.current) {
						activateTextFallback(
							"Voice connection was interrupted. Switched to Text Mode so you won't lose your progress."
						);
					}
				}
			};

			const offer = await pc.createOffer();
			await pc.setLocalDescription(offer);

			const sdpResponse = await fetch(
				webrtcUrl || "https://api.openai.com/v1/realtime/calls",
				{
					method: "POST",
					body: offer.sdp,
					headers: {
						Authorization: `Bearer ${clientSecret}`,
						"Content-Type": "application/sdp",
					},
				}
			);

			if (!sdpResponse.ok) {
				throw new Error("Voice WebRTC handshake failed.");
			}

			const answerSdp = await sdpResponse.text();
			await pc.setRemoteDescription({ type: "answer", sdp: answerSdp });
		} catch (err) {
			await activateTextFallback(
				getApiErrorMessage(
					err,
					"Could not connect live voice right now. Switched to Text Interview Mode so you can continue."
				)
			);
		}
	}, [activateTextFallback, appendTurn, onMintRealtimeSession]);

	// Start on mount
	useEffect(() => {
		if (initialMode === "text") {
			activateTextFallback("");
		} else {
			startVoiceConnection();
		}
		return () => {
			teardownWebRTC();
		};
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, []);

	// Elapsed timer + hard duration cap
	useEffect(() => {
		if (connectionState !== "connected" && connectionState !== "text") return undefined;
		const timer = setInterval(() => {
			setElapsedSeconds((prev) => {
				const next = prev + 1;
				if (next >= maxDurationSeconds && !completedRef.current) {
					handleFinish();
				}
				return next;
			});
		}, 1000);
		return () => clearInterval(timer);
	}, [connectionState, maxDurationSeconds, handleFinish]);

	const toggleMute = () => {
		if (!localStreamRef.current) return;
		const nextMuted = !isMuted;
		localStreamRef.current.getAudioTracks().forEach((track) => {
			track.enabled = !nextMuted;
		});
		setIsMuted(nextMuted);
	};

	const handleSendText = async (e) => {
		e.preventDefault();
		const cleaned = textInput.trim();
		if (!cleaned || sendingText || submitting) return;
		setTextInput("");

		// If still connected over WebRTC, we can also inject a typed turn directly over oai-events
		if (
			mode === "voice" &&
			dcRef.current &&
			dcRef.current.readyState === "open"
		) {
			appendTurn("candidate", cleaned);
			try {
				dcRef.current.send(
					JSON.stringify({
						type: "conversation.item.create",
						item: {
							type: "message",
							role: "user",
							content: [{ type: "input_text", text: cleaned }],
						},
					})
				);
				dcRef.current.send(JSON.stringify({ type: "response.create" }));
				setActivityState("ai_speaking");
			} catch {
				await activateTextFallback("Switched to Text Mode for your typed responses.");
			}
			return;
		}

		// Standard text-mode turn via backend
		appendTurn("candidate", cleaned);
		setSendingText(true);
		setActivityState("thinking");
		try {
			const res = await onTextTurn({ message: cleaned });
			if (res && res.reply) {
				appendTurn("interviewer", res.reply);
			}
		} catch (err) {
			setFallbackNotice(
				getApiErrorMessage(err, "Could not send your response. Please try again.")
			);
		} finally {
			setSendingText(false);
			setActivityState("listening");
		}
	};

	const remainingSeconds = Math.max(0, maxDurationSeconds - elapsedSeconds);
	const isTimeWarning = remainingSeconds <= 60 && remainingSeconds > 0;

	const statusLabel =
		connectionState === "connecting"
			? "Connecting live voice…"
			: connectionState === "ending"
			? "Evaluating interview…"
			: mode === "text"
			? sendingText
				? "AI Interviewer is typing…"
				: "Text Interview Mode"
			: isMuted
			? "Microphone Muted"
			: activityState === "ai_speaking"
			? "AI Interviewer Speaking"
			: "Listening to You";

	return (
		<div className='voice-room-card'>
			<audio ref={remoteAudioRef} autoPlay playsInline className='sr-only' />

			<div className='voice-room-header'>
				<div>
					<span className='voice-room-badge'>{badgeText}</span>
					<h2 className='voice-room-title'>{title}</h2>
					{subtitle && <p className='voice-room-subtitle'>{subtitle}</p>}
				</div>
				<div className={`voice-room-timer ${isTimeWarning ? "is-warning" : ""}`}>
					<span className='voice-timer-label'>Time</span>
					<span className='voice-timer-value'>
						{formatClock(elapsedSeconds)} / {formatClock(maxDurationSeconds)}
					</span>
				</div>
			</div>

			{fallbackNotice && (
				<div className='voice-notice-banner' role='status'>
					<FaExclamationTriangle aria-hidden='true' />
					<span>{fallbackNotice}</span>
				</div>
			)}

			{isTimeWarning && (
				<div className='voice-notice-banner is-warning' role='status'>
					<FaExclamationTriangle aria-hidden='true' />
					<span>Less than 1 minute remaining. The interview will submit automatically at the limit.</span>
				</div>
			)}

			<div className='voice-stage'>
				<div
					className={`voice-orb ${
						activityState === "ai_speaking"
							? "is-speaking"
							: connectionState === "connected" && !isMuted
							? "is-listening"
							: ""
					}`}
					aria-hidden='true'>
					{mode === "voice" ? (
						activityState === "ai_speaking" ? (
							<FaVolumeUp />
						) : isMuted ? (
							<FaMicrophoneSlash />
						) : (
							<FaMicrophone />
						)
					) : (
						<FaKeyboard />
					)}
				</div>
				<div className='voice-status-text'>{statusLabel}</div>

				<div className='voice-controls'>
					{mode === "voice" && (
						<>
							<button
								type='button'
								className={`ui-btn ${isMuted ? "ui-btn-danger-outline" : "ui-btn-secondary"}`}
								onClick={toggleMute}
								disabled={connectionState !== "connected" || submitting}>
								{isMuted ? <FaMicrophoneSlash aria-hidden='true' /> : <FaMicrophone aria-hidden='true' />}
								<span>{isMuted ? "Unmute Mic" : "Mute Mic"}</span>
							</button>
							<button
								type='button'
								className='ui-btn ui-btn-ghost'
								onClick={() =>
									activateTextFallback(
										"Switched to Text Mode. Type your answers below to continue the interview."
									)
								}
								disabled={submitting}>
								<FaKeyboard aria-hidden='true' />
								<span>Switch to Text</span>
							</button>
						</>
					)}
					<button
						type='button'
						className='ui-btn ui-btn-primary'
						onClick={handleFinish}
						disabled={submitting}>
						<FaStopCircle aria-hidden='true' />
						<span>{submitting ? "Submitting…" : submitLabel}</span>
					</button>
				</div>
			</div>

			<div className='voice-transcript-box' aria-live='polite'>
				<div className='voice-transcript-head'>Live Transcript</div>
				<div className='voice-transcript-feed'>
					{transcript.length === 0 && !streamingAiText ? (
						<p className='voice-transcript-empty'>
							{connectionState === "connecting"
								? "Connecting to your AI interviewer…"
								: "Your conversation transcript will appear here in real time."}
						</p>
					) : (
						<>
							{transcript.map((turn, idx) => (
								<div
									key={`turn-${idx}`}
									className={`transcript-bubble ${
										turn.speaker === "candidate" ? "is-candidate" : "is-interviewer"
									}`}>
									<div className='transcript-speaker'>
										{turn.speaker === "candidate" ? "You" : "AI Interviewer"}
									</div>
									<div className='transcript-text'>{turn.text}</div>
								</div>
							))}
							{streamingAiText && (
								<div className='transcript-bubble is-interviewer is-streaming'>
									<div className='transcript-speaker'>AI Interviewer</div>
									<div className='transcript-text'>{streamingAiText}</div>
								</div>
							)}
						</>
					)}
					<div ref={transcriptEndRef} />
				</div>

				<form className='voice-text-form' onSubmit={handleSendText}>
					<input
						type='text'
						className='ui-input'
						value={textInput}
						onChange={(e) => setTextInput(e.target.value)}
						placeholder={
							mode === "text"
								? "Type your interview answer and press Send…"
								: "Optional: type a response instead of speaking…"
						}
						disabled={sendingText || submitting || connectionState === "connecting"}
						aria-label='Type your interview answer'
					/>
					<button
						type='submit'
						className='ui-btn ui-btn-primary'
						disabled={
							!textInput.trim() ||
							sendingText ||
							submitting ||
							connectionState === "connecting"
						}>
						<FaPaperPlane aria-hidden='true' />
						<span>Send</span>
					</button>
				</form>
			</div>
		</div>
	);
}

export default VoiceInterviewRoom;
