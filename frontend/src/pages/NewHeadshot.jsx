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

		if (!imageStyle || !subjectType) {
			toast.error("Please fill in all fields");
			setLoading(false);
			return;
		}

		try {
			const imageUrlsArray = await Promise.all(
				imageUrls.map((image) => storeImage(image))
			);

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
			setFormData((prevState) => ({
				...prevState,
				imageUrls: Array.from(e.target.files),
			}));
		}
	};

	if (loading || checking) {
		return <Spinner />;
	}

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
								</div>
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
									Use front-facing, well-lit photos with minimal obstructions
									for best results.
								</p>
							</div>

							<button
								className='ui-btn ui-btn-primary ui-btn-lg ui-btn-full'
								type='submit'>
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
