import { useState, useEffect, useRef } from "react";
import { getAuth, onAuthStateChanged } from "firebase/auth";
import {
	getStorage,
	ref,
	uploadBytesResumable,
	uploadBytes,
	getDownloadURL,
} from "firebase/storage";
import { addDoc, collection, serverTimestamp } from "firebase/firestore";
import { db } from "../firebase.config";
import { useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import Spinner from "../components/Spinner";
import BackButton from "../components/BackButton";
import { toast } from "react-toastify";
import { v4 as uuidv4 } from "uuid";
import HeadshotUpgrade from "../components/HeadshotUpgrade";
import useHeadshotAccess from "../hooks/useHeadshotAccess";
import { isPartialHeadshots, partialHeadshotMessage } from "../utils/headshotStatus";
import { FaCheckCircle, FaLightbulb } from "react-icons/fa";

const MIN_PHOTOS = 4;
const MAX_PHOTO_BYTES = 10 * 1024 * 1024;

const STYLE_DESCRIPTIONS = {
	"Professional Headshot": "A polished, business-ready portrait with a softly blurred office background.",
	"Office Background": "A natural workplace setting, good for LinkedIn and company profiles.",
	"Studio Gray Background": "A clean, neutral gray studio backdrop that keeps the focus on you.",
	"White Background": "A bright, simple white backdrop, common on resumes and ID-style profiles.",
	"Dark Background": "A dramatic dark backdrop for a confident, executive look.",
};

const PROGRESS_STEPS = [
	{ key: "uploading", label: "Uploading your photos" },
	{ key: "generating", label: "Creating your headshots" },
	{ key: "saving", label: "Saving your headshots" },
];

function NewHeadshot() {
	const [loading, setLoading] = useState(false);
	const [formData, setFormData] = useState({
		imageStyle: "",
		subjectType: "",
		imageUrls: [],
	});

	const { imageStyle, subjectType, imageUrls } = formData;

	const { user } = useSelector((state) => state.auth);
	const { checking, allowed, accessError, setAllowed } = useHeadshotAccess(user);
	const [upgradeMessage, setUpgradeMessage] = useState(null);
	const [stage, setStage] = useState(null);
	const [elapsed, setElapsed] = useState(0);
	const [previews, setPreviews] = useState([]);
	const [photoError, setPhotoError] = useState(null);

	useEffect(() => {
		if (!loading) return undefined;
		const started = Date.now();
		setElapsed(0);
		const timer = setInterval(() => setElapsed(Math.floor((Date.now() - started) / 1000)), 1000);
		return () => clearInterval(timer);
	}, [loading]);

	useEffect(() => {
		const urls = imageUrls.map((file) => URL.createObjectURL(file));
		setPreviews(urls);
		return () => urls.forEach((url) => URL.revokeObjectURL(url));
	}, [imageUrls]);

	const auth = getAuth();
	const navigate = useNavigate();
	const isMounted = useRef(false);

	useEffect(() => {
		isMounted.current = true;

		const unsubscribe = onAuthStateChanged(auth, (user) => {
			if (user && isMounted.current) {
				setFormData((prevState) => ({ ...prevState, userRef: user.uid }));
			} else {
				navigate("/signin");
			}
		});

		return () => {
			isMounted.current = false;
			unsubscribe();
		};
	}, [auth, navigate]);

	const storeImage = async (image) => {
		return new Promise((resolve, reject) => {
			const storage = getStorage();
			const fileName = `${auth.currentUser.uid}-${image.name}-${uuidv4()}`;
			const storageRef = ref(storage, "images/" + fileName);

			const uploadTask = uploadBytesResumable(storageRef, image);

			uploadTask.on(
				"state_changed",
				(snapshot) => {
					const progress =
						(snapshot.bytesTransferred / snapshot.totalBytes) * 100;
					console.log("Upload is " + progress + "% done");
				},
				(error) => {
					reject(error);
				},
				() => {
					getDownloadURL(uploadTask.snapshot.ref).then((downloadURL) => {
						resolve(downloadURL);
					});
				}
			);
		});
	};

	const onSubmit = async (e) => {
		e.preventDefault();
		setLoading(true);
		setStage("uploading");

		if (!imageStyle || !subjectType) {
			toast.error("Please fill in all fields");
			setLoading(false);
			setStage(null);
			return;
		}

		if (imageUrls.length < MIN_PHOTOS) {
			toast.error("Please upload at least " + MIN_PHOTOS + " photos.");
			setLoading(false);
			setStage(null);
			return;
		}

		try {
			const imageUrlsArray = await Promise.all(
				imageUrls.slice(0, MIN_PHOTOS).map((image) => storeImage(image))
			);
			setStage("generating");

			// Prepare the request body
			const body = {
				workflow_id: "wkf_7vwHTbRuZ8qaNZ",
				input: {
					gender: subjectType.toLowerCase(),
					image_style: imageStyle,
					sample_image_url: imageUrlsArray[0],
					sample_image_url_1: imageUrlsArray[1],
					sample_image_url_2: imageUrlsArray[2],
					sample_image_url_3: imageUrlsArray[3],
				},
			};

			// Send a POST request to your backend
			const response = await fetch("/api/leap-ai", {
				method: "POST",
				headers: {
					"Content-Type": "application/json",
					Authorization: `Bearer ${user?.token}`,
				},
				body: JSON.stringify(body),
			});

			if (response.status === 402) {
				const data = await response.json().catch(() => ({}));
				setUpgradeMessage(data.message || null);
				setAllowed(false);
				return;
			}

			if (!response.ok) {
				const data = await response.json().catch(() => ({}));
				throw new Error(data.message || `HTTP error! status: ${response.status}`);
			}

			const data = await response.json();

			// After receiving the data, create a new document in Firestore
			// Replicate removes generated images about an hour after creation, so
			// copy finished images into Firebase Storage and keep those links.
			setStage("saving");
			const outputUrls = await storeGeneratedImages(
				data.output && Array.isArray(data.output.face_generations)
					? data.output.face_generations
					: []
			);

			const workflowRunDoc = {
				outputUrls,
				provider: "replicate",
				userId: auth.currentUser.uid,
				workflowRunId: data.id,
				gender: data.input.gender,
				imageStyle: data.input.image_style,
				imageUrls: [
					data.input.sample_image_url,
					data.input.sample_image_url_1,
					data.input.sample_image_url_2,
					data.input.sample_image_url_3,
				],
				createdAt: serverTimestamp(),
				status: data.status,
				...(Number.isInteger(data.requested_count) ? { requestedCount: data.requested_count } : {}),
			};

			await addDoc(collection(db, "workflowRuns"), workflowRunDoc);

			const generatedCount = outputUrls.length;
			if (isPartialHeadshots(data.status, data.requested_count, generatedCount)) {
				toast.warn(partialHeadshotMessage(generatedCount, data.requested_count), { autoClose: 12000 });
			} else {
				toast.success(
					"Your new headshot is being created! Click the 'View Headshots' button on the dashboard to see the finished product. It may take a few minutes."
				);
			}
		} catch (error) {
			console.error("Error:", error);
			toast.error(
				error.message && !/^HTTP error/.test(error.message) && !/fetch/i.test(error.message)
					? error.message
					: "Failed to upload images or create prompt."
			);
		} finally {
			setLoading(false);
			setStage(null);
		}
	};

	const storeGeneratedImages = async (urls) => {
		const storage = getStorage();
		const saved = await Promise.all(
			urls.map(async (url, index) => {
				try {
					const response = await fetch(
						`/api/leap-ai/image?url=${encodeURIComponent(url)}`,
						{ headers: { Authorization: `Bearer ${user?.token}` } }
					);
					if (!response.ok) return url;
					const blob = await response.blob();
					const extension = blob.type === "image/png" ? "png" : "jpg";
					const fileRef = ref(
						storage,
						`headshots/${auth.currentUser.uid}-${uuidv4()}-${index + 1}.${extension}`
					);
					await uploadBytes(fileRef, blob, { contentType: blob.type || "image/jpeg" });
					return await getDownloadURL(fileRef);
				} catch (error) {
					console.error("Could not save a generated headshot:", error);
					return url;
				}
			})
		);
		return saved;
	};

	const onMutate = (e) => {
		if (e.target.files) {
			const files = Array.from(e.target.files);
			const invalidType = files.find((file) => file.type ? !/^image\/(jpeg|png)$/.test(file.type) : !/\.(jpe?g|png)$/i.test(file.name));
			const tooLarge = files.find((file) => file.size > MAX_PHOTO_BYTES);
			if (invalidType) {
				setPhotoError("Please upload JPG or PNG photos only.");
			} else if (tooLarge) {
				setPhotoError("Each photo must be 10 MB or smaller.");
			} else if (files.length > 0 && files.length < MIN_PHOTOS) {
				setPhotoError("You selected " + files.length + (files.length === 1 ? " photo" : " photos") + ". Please select at least " + MIN_PHOTOS + ".");
			} else {
				setPhotoError(null);
			}
			setFormData((prevState) => ({
				...prevState,
				imageUrls: files,
			}));
		}
	};

	if (checking) {
		return <Spinner />;
	}

	const stageIndex = PROGRESS_STEPS.findIndex((step) => step.key === stage);

	return (
		<div className='workspace-page'>
			<div className='site-container workspace-narrow'>
				<BackButton url='/headshots' label='Back to My Headshots' />

				<header className='workspace-header'>
					<div className='section-eyebrow'>AI Headshots</div>
					<h1 className='workspace-title'>Generate New Headshots</h1>
					<p className='workspace-subtitle'>
						Choose your subject type and preferred background style, then upload
						at least 4 clear, well-lit photos of yourself.
					</p>
				</header>

				{!allowed ? (
					<HeadshotUpgrade message={upgradeMessage || accessError} />
				) : loading ? (
					<div className='ui-card headshot-progress' role='status' aria-live='polite'>
						<h2 className='ui-card-title'>Creating your headshots</h2>
						<ol className='progress-steps'>
							{PROGRESS_STEPS.map((step, index) => (
								<li
									key={step.key}
									className={
										index < stageIndex ? "is-done" : index === stageIndex ? "is-active" : ""
									}>
									<span className='progress-step-icon' aria-hidden='true'>
										{index < stageIndex ? <FaCheckCircle /> : index + 1}
									</span>
									<span>{step.label}</span>
								</li>
							))}
						</ol>
						<p className='ui-card-desc'>
							This usually takes about a minute. Please keep this page open
							until it finishes.
						</p>
						<p className='headshot-progress-time'>
							Elapsed time: {Math.floor(elapsed / 60)}:{String(elapsed % 60).padStart(2, "0")}
						</p>
					</div>
				) : (
					<div className='ui-card'>
						<form className='ui-form' onSubmit={onSubmit}>
							<div className='ui-form-grid ui-form-grid-2'>
								<div className='ui-field'>
									<label className='ui-label' htmlFor='subjectType'>
										Subject Type
									</label>
									<select
										id='subjectType'
										name='subjectType'
										value={subjectType}
										onChange={(e) =>
											setFormData({ ...formData, subjectType: e.target.value })
										}
										required
										className='ui-select'>
										<option value=''>Select Subject Type</option>
										<option value='Male'>Male</option>
										<option value='Female'>Female</option>
										<option value='Other'>Other</option>
									</select>
								</div>

								<div className='ui-field'>
									<label className='ui-label' htmlFor='imageStyle'>
										Image Style
									</label>
									<select
										id='imageStyle'
										name='imageStyle'
										value={imageStyle}
										onChange={(e) =>
											setFormData({ ...formData, imageStyle: e.target.value })
										}
										required
										className='ui-select'>
										<option value=''>Select Image Style</option>
										<option value='Professional Headshot'>
											Professional Headshot
										</option>
										<option value='Office Background'>Office Background</option>
										<option value='Studio Gray Background'>
											Studio Gray Background
										</option>
										<option value='White Background'>White Background</option>
										<option value='Dark Background'>Dark Background</option>
									</select>
									{STYLE_DESCRIPTIONS[imageStyle] && (
										<p className='ui-field-hint'>{STYLE_DESCRIPTIONS[imageStyle]}</p>
									)}
								</div>
							</div>

							<div className='photo-guidance'>
								<h2 className='photo-guidance-title'>
									<FaLightbulb aria-hidden='true' /> Tips for great results
								</h2>
								<ul>
									<li>Use recent, front-facing photos where your face is clearly visible.</li>
									<li>Choose even, natural lighting and avoid harsh shadows or heavy filters.</li>
									<li>Skip sunglasses, hats, and photos with other people in them.</li>
									<li>Include a little variety in angle, expression, and outfit.</li>
									<li>Show your head and shoulders, similar to a LinkedIn profile photo.</li>
								</ul>
							</div>

							<div className='ui-field'>
								<label className='ui-label' htmlFor='images'>
									Upload at least 4 photos (JPG or PNG)
								</label>
								<div className='file-dropzone'>
									<input
										type='file'
										id='images'
										onChange={onMutate}
										max='4'
										min='4'
										accept='.jpg,.png,.jpeg'
										multiple
										required
									/>
								</div>
								<p className='ui-field-hint'>
									{imageUrls.length > 0
										? imageUrls.length + (imageUrls.length === 1 ? " photo" : " photos") + " selected" +
										  (imageUrls.length > MIN_PHOTOS ? ". The first " + MIN_PHOTOS + " will be used." : ".")
										: "Use front-facing, well-lit photos with minimal obstructions for best results."}
								</p>
								{photoError && (
									<p role='alert' className='field-error'>
										{photoError}
									</p>
								)}
								{previews.length > 0 && (
									<div className='photo-preview-grid'>
										{previews.map((url, index) => (
											<img key={url} src={url} alt={"Selected photo " + (index + 1)} />
										))}
									</div>
								)}
							</div>

							<button
								className='ui-btn ui-btn-primary ui-btn-lg ui-btn-full'
								type='submit'
								disabled={Boolean(photoError) || imageUrls.length < MIN_PHOTOS}>
								Create Headshots
							</button>
						</form>
					</div>
				)}
			</div>
		</div>
	);
}

export default NewHeadshot;
