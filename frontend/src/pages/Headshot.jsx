import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { toast } from "react-toastify";
import { useSelector } from "react-redux";
import { getAuth } from "firebase/auth";
import {
	collection,
	query,
	where,
	getDocs,
	updateDoc,
} from "firebase/firestore";
import {
	getStorage,
	ref,
	uploadBytes,
	getDownloadURL,
} from "firebase/storage";
import { db } from "../firebase.config";
import Spinner from "../components/Spinner";
import HeadshotUpgrade from "../components/HeadshotUpgrade";
import { getRequestedCount, isPartialHeadshots, partialHeadshotMessage } from "../utils/headshotStatus";

const POLL_INTERVAL_MS = 5000;
const MAX_POLLS = 36; // about 3 minutes

const isPending = (status) =>
	["queued", "running", "starting", "processing", "started", "pending"].includes(status);

// Copies finished images from Replicate into Firebase Storage, because
// Replicate removes API output files about an hour after creation.
async function saveGeneratedImages(urls, token, uid) {
	const storage = getStorage();
	return Promise.all(
		urls.map(async (url, index) => {
			try {
				const response = await fetch(
					`/api/leap-ai/image?url=${encodeURIComponent(url)}`,
					{ headers: { Authorization: `Bearer ${token}` } }
				);
				if (!response.ok) return url;
				const blob = await response.blob();
				const extension = blob.type === "image/png" ? "png" : "jpg";
				const fileRef = ref(
					storage,
					`headshots/${uid}-${Date.now()}-${index + 1}.${extension}`
				);
				await uploadBytes(fileRef, blob, { contentType: blob.type || "image/jpeg" });
				return await getDownloadURL(fileRef);
			} catch (error) {
				console.error("Could not save a generated headshot:", error);
				return url;
			}
		})
	);
}

async function findSavedRun(uid, runId) {
	// Same single-field query as the My Headshots list, so no composite
	// Firestore index is needed.
	const q = query(collection(db, "workflowRuns"), where("userId", "==", uid));
	const snapshot = await getDocs(q);
	return snapshot.docs.find((doc) => doc.data().workflowRunId === runId) || null;
}

function Headshot() {
	const { id } = useParams(); // This ID should be the workflowRunId
	const [runDetails, setRunDetails] = useState(null);
	const [upgradeMessage, setUpgradeMessage] = useState(null);
	const [loadError, setLoadError] = useState(null);
	const { user } = useSelector((state) => state.auth);

	useEffect(() => {
		let cancelled = false;
		let timer = null;
		let polls = 0;

		const showError = (message) => {
			if (cancelled) return;
			setLoadError(message);
			toast.error(message);
		};

		const fetchRunDetails = async () => {
			const auth = getAuth();
			const uid = auth.currentUser && auth.currentUser.uid;
			let savedDoc = null;
			let saved = null;
			try {
				if (uid) {
					savedDoc = await findSavedRun(uid, id);
					saved = savedDoc ? savedDoc.data() : null;
				}
			} catch (error) {
				console.error("Could not read saved headshot:", error);
			}

			const savedInputs = saved && Array.isArray(saved.imageUrls) ? saved.imageUrls.filter(Boolean) : [];
			const inputFromSaved = {};
			savedInputs.forEach((url, index) => {
				inputFromSaved[index === 0 ? "sample_image_url" : `sample_image_url_${index}`] = url;
			});
			const savedCreated = saved && saved.createdAt && saved.createdAt.toDate
				? saved.createdAt.toDate().toISOString()
				: null;

			// Finished images that were already copied to Firebase Storage.
			if (saved && Array.isArray(saved.outputUrls) && saved.outputUrls.length > 0) {
				if (!cancelled) {
					const requestedCount = getRequestedCount(saved, null, id);
					setRunDetails({
						status: isPartialHeadshots(saved.status, requestedCount, saved.outputUrls.length)
							? "partial"
							: "succeeded",
						requested_count: requestedCount,
						created_at: savedCreated,
						started_at: null,
						ended_at: null,
						input: inputFromSaved,
						output: { face_generations: saved.outputUrls },
					});
				}
				return;
			}

			try {
				const response = await fetch(`/api/leap-ai/runs/${id}`, {
					headers: {
						Authorization: `Bearer ${user?.token}`,
					},
				});
				if (!response.ok) {
					const data = await response.json().catch(() => ({}));
					if (response.status === 402) {
						if (!cancelled) {
							setUpgradeMessage(
								data.message ||
									"Headshots require an active subscription. Please subscribe to view professional headshots."
							);
						}
						return;
					}
					showError(data.message || "Could not load headshot details.");
					return;
				}
				const data = await response.json();
				const requestedCount = getRequestedCount(saved, data, id);
				let generated =
					data.output && Array.isArray(data.output.face_generations)
						? data.output.face_generations
						: [];

				if (generated.length > 0 && !isPending(data.status) && uid) {
					const stored = await saveGeneratedImages(generated, user?.token, uid);
					generated = stored;
					if (savedDoc && stored.some((url, i) => url !== data.output.face_generations[i])) {
						try {
							await updateDoc(savedDoc.ref, {
								outputUrls: stored,
								status: isPartialHeadshots(data.status, requestedCount, stored.length) ? "partial" : data.status,
								...(requestedCount ? { requestedCount } : {}),
							});
						} catch (error) {
							console.error("Could not update saved headshot:", error);
						}
					}
				}

				if (cancelled) return;
				setRunDetails({
					...data,
					status: isPartialHeadshots(data.status, requestedCount, generated.length) ? "partial" : data.status,
					requested_count: requestedCount,
					created_at: data.created_at || savedCreated,
					input: { ...inputFromSaved, ...(data.input || {}) },
					output: { face_generations: generated },
				});

				if (isPending(data.status) && polls < MAX_POLLS) {
					polls += 1;
					timer = setTimeout(fetchRunDetails, POLL_INTERVAL_MS);
				}
			} catch (error) {
				console.error("Fetch error:", error);
				showError("Could not load headshot details.");
			}
		};

		if (user?.token) fetchRunDetails();
		return () => {
			cancelled = true;
			if (timer) clearTimeout(timer);
		};
	}, [id, user]);

	if (upgradeMessage) {
		return (
			<div className='headshot-container'>
				<h1>Headshot</h1>
				<HeadshotUpgrade message={upgradeMessage} />
			</div>
		);
	}

	if (loadError) {
		return (
			<div className='headshot-container'>
				<h1>Headshot</h1>
				<p>{loadError}</p>
			</div>
		);
	}

	if (!runDetails) {
		return (
			<div className='headshot-container'>
				<h1>Loading Headshot Details...</h1>
				<Spinner />
			</div>
		);
	}

	const input = runDetails.input || {};
	const generated =
		runDetails.output && Array.isArray(runDetails.output.face_generations)
			? runDetails.output.face_generations
			: [];
	const pending = isPending(runDetails.status);
	const formatTime = (value) => (value ? new Date(value).toLocaleString() : "N/A");

	return (
		<div className='headshot-container'>
			<h1>Headshot ({formatTime(runDetails.created_at)})</h1>
			<div className='headshot-detail'>
				<p>
					<strong>Run ID:</strong> {id}
				</p>
				<p>
					<strong>Status:</strong> {runDetails.status}
				</p>
				<p>
					<strong>Created At:</strong> {formatTime(runDetails.created_at)}
				</p>
				<p>
					<strong>Started At:</strong> {formatTime(runDetails.started_at)}
				</p>
				<p>
					<strong>Ended At:</strong> {formatTime(runDetails.ended_at)}
				</p>
			</div>
			<div className='headshot-section'>
				<h2>Input Images</h2>
				<div className='headshot-images'>
					{Object.keys(input)
						.filter((key) => key.startsWith("sample_image_url") && input[key])
						.map((key) => (
							<a
								key={key}
								href={input[key]}
								target='_blank'
								rel='noopener noreferrer'>
								<img src={input[key]} alt='Sample' />
							</a>
						))}
				</div>
			</div>
			<div className='headshot-section'>
				<h2>Generated Headshots</h2>
				{isPartialHeadshots(runDetails.status, runDetails.requested_count, generated.length) && (
					<div role='status' style={{ padding: "12px 16px", marginBottom: "16px", background: "#fff4ce", color: "#664d03", borderRadius: "6px" }}>
						{partialHeadshotMessage(generated.length, runDetails.requested_count)}{" "}
						<Link to='/new-headshot'>Create new headshots</Link>
					</div>
				)}
				<div className='headshot-output'>
					{generated.length > 0 && !pending ? (
						generated.map((url, index) => (
							<a
								key={index}
								href={url}
								download={`generated_headshot_${index + 1}.jpg`}
								target='_blank'
								rel='noopener noreferrer'>
								<img src={url} alt={`Generated headshot ${index + 1}`} />
							</a>
						))
					) : (
						<p>
							{pending
								? "Your headshots are still being created. This page updates automatically."
								: runDetails.status === "failed"
								? "This headshot could not be generated. Please try creating a new one."
								: "No generated headshots are available."}
						</p>
					)}
				</div>
			</div>
		</div>
	);
}

export default Headshot;
