import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { toast } from "react-toastify";
import { useSelector } from "react-redux";
import { getAuth, onAuthStateChanged } from "firebase/auth";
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
import BackButton from "../components/BackButton";
import HeadshotUpgrade from "../components/HeadshotUpgrade";
import { getRequestedCount, isPartialHeadshots, partialHeadshotMessage } from "../utils/headshotStatus";
import { availableImages, imageList, isReplicateUrl, temporaryImagesExpired } from "../utils/headshotImages";
import { FaDownload } from "react-icons/fa";

// Download an image file. Cross-origin links ignore the download attribute,
// so fetch the image and save it as a file; if that fails, open it in a new tab.
async function downloadImage(url, filename, token) {
	const saveBlob = (blob) => {
		const objectUrl = URL.createObjectURL(blob);
		const link = document.createElement("a");
		link.href = objectUrl;
		link.download = filename;
		document.body.appendChild(link);
		link.click();
		document.body.removeChild(link);
		setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
	};
	try {
		const response = await fetch(url, { mode: "cors" });
		if (!response.ok) throw new Error("fetch failed");
		saveBlob(await response.blob());
		return;
	} catch (error) {
		// Fall through to the proxy for temporary Replicate images.
	}
	if (isReplicateUrl(url) && token) {
		try {
			const response = await fetch("/api/leap-ai/image?url=" + encodeURIComponent(url), {
				headers: { Authorization: "Bearer " + token },
			});
			if (response.ok) {
				saveBlob(await response.blob());
				return;
			}
		} catch (error) {
			// Fall through to opening the image.
		}
	}
	window.open(url, "_blank", "noopener,noreferrer");
}

const POLL_INTERVAL_MS = 5000;
const MAX_POLLS = 36; // about 3 minutes

const isPending = (status) =>
	["queued", "running", "starting", "processing", "started", "pending"].includes(status);

// On a direct load or reload, Firebase restores the signed-in user
// asynchronously. The first notification tells us which user, if any, is ready.
function waitForRestoredUser(auth) {
	return new Promise((resolve, reject) => {
		let resolved = false;
		let unsubscribe = null;
		unsubscribe = onAuthStateChanged(
			auth,
			(firebaseUser) => {
				resolved = true;
				if (unsubscribe) unsubscribe();
				resolve(firebaseUser);
			},
			(error) => {
				resolved = true;
				if (unsubscribe) unsubscribe();
				reject(error);
			}
		);
		if (resolved && unsubscribe) unsubscribe();
	});
}

// Copies finished images from Replicate into Firebase Storage, because
// Replicate removes API output files about an hour after creation.
async function saveGeneratedImages(urls, token, uid) {
	const storage = getStorage();
	return Promise.all(
		urls.map(async (url, index) => {
			if (!isReplicateUrl(url)) return url;
			try {
				const response = await fetch(
					"/api/leap-ai/image?url=" + encodeURIComponent(url),
					{ headers: { Authorization: "Bearer " + token } }
				);
				if (!response.ok) return url;
				const blob = await response.blob();
				const extension = blob.type === "image/png" ? "png" : "jpg";
				const fileRef = ref(
					storage,
					"headshots/" + uid + "-" + Date.now() + "-" + (index + 1) + "." + extension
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

function HeadshotImage({ url, alt, download, token, showDownload }) {
	const [downloading, setDownloading] = useState(false);
	const [failed, setFailed] = useState(false);
	useEffect(() => setFailed(false), [url]);
	if (failed) {
		return <p className="headshot-image-unavailable">This image is no longer available.</p>;
	}
	const handleDownload = async () => {
		setDownloading(true);
		try {
			await downloadImage(url, download || "headshot.jpg", token);
		} finally {
			setDownloading(false);
		}
	};
	return (
		<>
			<a href={url} download={download} target="_blank" rel="noopener noreferrer">
				<img src={url} alt={alt} onError={() => setFailed(true)} />
			</a>
			{showDownload && (
				<div className="headshot-photo-footer">
					<button
						type="button"
						className="ui-btn ui-btn-secondary ui-btn-sm"
						onClick={handleDownload}
						disabled={downloading}>
						<FaDownload aria-hidden="true" />
						<span>{downloading ? "Downloading..." : "Download"}</span>
					</button>
				</div>
			)}
		</>
	);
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
		setRunDetails(null);
		setLoadError(null);
		setUpgradeMessage(null);

		const showError = (message) => {
			if (cancelled) return;
			setLoadError(message);
			toast.error(message);
		};

		const fetchRunDetails = async () => {
			const auth = getAuth();
			let uid;
			let savedDoc = null;
			let saved = null;
			try {
				const firebaseUser = await waitForRestoredUser(auth);
				if (cancelled) return;
				uid = firebaseUser && firebaseUser.uid;
				if (!uid) {
					showError("Please sign in again to view your headshots.");
					return;
				}
				savedDoc = await findSavedRun(uid, id);
				saved = savedDoc ? savedDoc.data() : null;
			} catch (error) {
				console.error("Could not read saved headshot:", error);
				showError("Could not load your saved headshots. Please refresh the page and try again.");
				return;
			}
			if (cancelled) return;

			const savedInputs = saved && Array.isArray(saved.imageUrls) ? imageList(saved.imageUrls) : [];
			const inputFromSaved = {};
			savedInputs.forEach((url, index) => {
				inputFromSaved[index === 0 ? "sample_image_url" : "sample_image_url_" + index] = url;
			});
			const savedCreated = saved && saved.createdAt && saved.createdAt.toDate
				? saved.createdAt.toDate().toISOString()
				: null;

			const showSaved = (urls, originalCount, latest = {}) => {
				if (cancelled) return;
				const requestedCount = getRequestedCount(saved, latest.data || null, id);
				const created = savedCreated || (latest.data && latest.data.created_at) || null;
				const images = latest.expired ? imageList(urls).filter((url) => !isReplicateUrl(url)) : availableImages(urls, created);
				const missing = Math.max(0, originalCount - images.length);
				let status = "succeeded";
				if (images.length === 0) {
					status = "unavailable";
				} else if (isPartialHeadshots((latest.data && latest.data.status) || (saved && saved.status), requestedCount, originalCount)) {
					status = "partial";
				}
				const apiInput = (latest.data && latest.data.input) || {};
				setRunDetails({
					status,
					requested_count: requestedCount,
					created_at: created || (latest.data && latest.data.created_at) || null,
					started_at: (latest.data && latest.data.started_at) || null,
					ended_at: (latest.data && latest.data.ended_at) || null,
					input: { ...apiInput, ...inputFromSaved },
					output: { face_generations: images },
					unavailable_count: missing,
				});
			};

			const persist = async (stored, status, requestedCount) => {
				if (!savedDoc || !stored.some((url) => !isReplicateUrl(url))) return;
				try {
					await updateDoc(savedDoc.ref, {
						outputUrls: stored,
						status: isPartialHeadshots(status, requestedCount, stored.length) ? "partial" : status,
						...(requestedCount ? { requestedCount } : {}),
					});
				} catch (error) {
					console.error("Could not update saved headshot:", error);
				}
			};

			const savedOutputs = saved ? imageList(saved.outputUrls) : [];
			if (savedOutputs.length > 0) {
				// Permanent copies always win, and never need the temporary service.
				if (!savedOutputs.some(isReplicateUrl)) {
					showSaved(savedOutputs, savedOutputs.length);
					return;
				}

				if (temporaryImagesExpired(savedCreated)) {
					showSaved(savedOutputs, savedOutputs.length, { expired: true });
					return;
				}

				// Older record whose temporary images may still be available:
				// keep existing permanent copies and try to copy the rest.
				const stored = await saveGeneratedImages(savedOutputs, user?.token, uid);
				const changed = stored.some((url, index) => url !== savedOutputs[index]);
				if (changed) {
					const requestedCount = getRequestedCount(saved, null, id) ||
						(id.startsWith("rpl-") ? id.slice(4).split("-").filter((part) => !/^of[1-8]$/.test(part)).length : null);
					const currentStatus = (saved && ["partial", "succeeded"].includes(saved.status)) ? saved.status : "succeeded";
					await persist(stored, currentStatus, requestedCount);
				}
				showSaved(stored, stored.length);
				return;
			}

			try {
				const response = await fetch("/api/leap-ai/runs/" + id, {
					headers: {
						Authorization: "Bearer " + user?.token,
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
					if (response.status === 410 && saved) {
						// The temporary images expired or belong to the retired service.
						showSaved([], 0, { expired: true });
						return;
					}
					showError(data.message || "Could not load headshot details.");
					return;
				}
				const data = await response.json();
				if (cancelled) return;
				const requestedCount = getRequestedCount(saved, data, id);
				const generated = data.output ? imageList(data.output.face_generations) : [];

				if (generated.length > 0 && !isPending(data.status)) {
					const created = savedCreated || data.created_at;
					let stored;
					let expired = temporaryImagesExpired(created);
					if (expired) {
						stored = generated.filter((url) => !isReplicateUrl(url));
					} else {
						stored = await saveGeneratedImages(generated, user?.token, uid);
						await persist(stored, data.status, requestedCount);
					}
					expired = expired || temporaryImagesExpired(created);
					showSaved(stored, generated.length, { data, expired });
					return;
				}

				if (cancelled) return;
				setRunDetails({
					...data,
					requested_count: requestedCount,
					created_at: data.created_at || savedCreated,
					input: { ...(data.input || {}), ...inputFromSaved },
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
			<div className='workspace-page'>
				<div className='site-container'>
					<BackButton url='/headshots' label='Back to My Headshots' />
					<h1 className='workspace-title'>Headshot</h1>
					<HeadshotUpgrade message={upgradeMessage} />
				</div>
			</div>
		);
	}

	if (loadError) {
		return (
			<div className='workspace-page'>
				<div className='site-container workspace-narrow'>
					<BackButton url='/headshots' label='Back to My Headshots' />
					<h1 className='workspace-title'>Headshot</h1>
					<div className='ui-alert ui-alert-danger'>{loadError}</div>
				</div>
			</div>
		);
	}

	if (!runDetails) {
		return (
			<div className='workspace-page'>
				<div className='site-container workspace-narrow'>
					<h1 className='workspace-title'>Loading Headshot Details...</h1>
					<Spinner />
				</div>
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
		<div className='workspace-page'>
			<div className='site-container'>
				<BackButton url='/headshots' label='Back to My Headshots' />

				<header className='workspace-header'>
					<div className='section-eyebrow'>Headshot Set</div>
					<h1 className='workspace-title'>
						Headshot ({formatTime(runDetails.created_at)})
					</h1>
				</header>

				<div className='doc-meta-grid'>
					<div className='doc-meta-item'>
						<div className='doc-meta-label'>Run ID</div>
						<div className='doc-meta-value'>{id}</div>
					</div>
					<div className='doc-meta-item'>
						<div className='doc-meta-label'>Status</div>
						<div className='doc-meta-value'>{runDetails.status}</div>
					</div>
					<div className='doc-meta-item'>
						<div className='doc-meta-label'>Created At</div>
						<div className='doc-meta-value'>
							{formatTime(runDetails.created_at)}
						</div>
					</div>
				</div>

				<section className='ui-card'>
					<h2 className='ui-card-title'>Generated Headshots</h2>
					{isPartialHeadshots(
						runDetails.status,
						runDetails.requested_count,
						generated.length
					) && (
						<div
							role='status'
							className='ui-alert ui-alert-warning'
							style={{ marginTop: "var(--space-3)", marginBottom: "var(--space-4)" }}>
							<div>
								{partialHeadshotMessage(
									generated.length,
									runDetails.requested_count
								)}{" "}
								<Link to='/new-headshot' className='auth-link'>
									Create new headshots
								</Link>
							</div>
						</div>
					)}
					{runDetails.unavailable_count > 0 && generated.length > 0 && (
						<p role='status' className='ui-alert ui-alert-info' style={{ marginTop: "var(--space-3)", marginBottom: "var(--space-4)" }}>
							{runDetails.unavailable_count === 1
								? "One image from this set is no longer available."
								: runDetails.unavailable_count +
								  " images from this set are no longer available."}{" "}
							The saved images are shown below.
						</p>
					)}
					<div className='headshot-grid'>
						{generated.length > 0 && !pending ? (
							generated.map((url, index) => (
								<div key={url + "-" + index} className='headshot-photo-card'>
									<HeadshotImage
										url={url}
										download={"generated_headshot_" + (index + 1) + ".jpg"}
										alt={"Generated headshot " + (index + 1)}
										token={user?.token}
										showDownload
									/>
								</div>
							))
						) : runDetails.status === "unavailable" ? (
							<div role='status' className='ui-alert ui-alert-warning'>
								<div>
									<p>
										These headshots are no longer available because they were not
										saved permanently and the temporary images have expired.
									</p>
									<Link to='/new-headshot' className='auth-link'>
										Create new headshots
									</Link>
								</div>
							</div>
						) : (
							<p className='ui-card-desc'>
								{pending
									? "Your headshots are still being created. This page updates automatically."
									: runDetails.status === "failed"
									? "This headshot could not be generated. Please try creating a new one."
									: "No generated headshots are available."}
							</p>
						)}
					</div>
				</section>

				<section className='ui-card'>
					<h2 className='ui-card-title'>Input Images</h2>
					<div className='headshot-grid'>
						{Object.keys(input)
							.filter((key) => key.startsWith("sample_image_url") && input[key])
							.map((key) => (
								<div key={key} className='headshot-photo-card'>
									<HeadshotImage url={input[key]} alt='Sample' />
								</div>
							))}
						{!Object.keys(input).some(
							(key) => key.startsWith("sample_image_url") && input[key]
						) && (
							<p className='ui-card-desc'>
								No original images are available for this headshot set.
							</p>
						)}
					</div>
				</section>
			</div>
		</div>
	);
}

export default Headshot;
