import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { toast } from "react-toastify";
import { useSelector } from "react-redux";
import Spinner from "../components/Spinner";
import HeadshotUpgrade from "../components/HeadshotUpgrade";

function Headshot() {
	const { id } = useParams(); // This ID should be the workflowRunId
	const [runDetails, setRunDetails] = useState(null);
	const [upgradeMessage, setUpgradeMessage] = useState(null);
	const [loadError, setLoadError] = useState(null);
	const { user } = useSelector((state) => state.auth);

	useEffect(() => {
		const fetchRunDetails = async () => {
			try {
				const response = await fetch(`/api/leap-ai/runs/${id}`, {
					headers: {
						Authorization: `Bearer ${user?.token}`,
					},
				});
				if (!response.ok) {
					const data = await response.json().catch(() => ({}));
					if (response.status === 402) {
						setUpgradeMessage(
							data.message ||
								"Headshots require an active subscription. Please subscribe to view professional headshots."
						);
						return;
					}
					setLoadError(data.message || "Could not load headshot details.");
					toast.error(data.message || "Could not load headshot details.");
					return;
				}
				const data = await response.json();
				setRunDetails(data);
			} catch (error) {
				console.error("Fetch error:", error);
				setLoadError("Could not load headshot details.");
				toast.error("Could not load headshot details.");
			}
		};

		if (user?.token) fetchRunDetails();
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
	const pending = ["queued", "running", "started", "pending"].includes(
		runDetails.status
	);

	return (
		<div className='headshot-container'>
			<h1>Headshot ({new Date(runDetails.created_at).toLocaleString()})</h1>
			<div className='headshot-detail'>
				<p>
					<strong>Run ID:</strong> {id}
				</p>
				<p>
					<strong>Status:</strong> {runDetails.status}
				</p>
				<p>
					<strong>Created At:</strong>{" "}
					{new Date(runDetails.created_at).toLocaleString()}
				</p>
				<p>
					<strong>Started At:</strong>{" "}
					{runDetails.started_at
						? new Date(runDetails.started_at).toLocaleString()
						: "N/A"}
				</p>
				<p>
					<strong>Ended At:</strong>{" "}
					{runDetails.ended_at
						? new Date(runDetails.ended_at).toLocaleString()
						: "N/A"}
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
				<div className='headshot-output'>
					{generated.length > 0 ? (
						generated.map((url, index) => (
							<a
								key={index}
								href={url}
								download={`generated_face_${index + 1}.jpg`}
								target='_blank'
								rel='noopener noreferrer'>
								<img src={url} alt={`Generated Face ${index + 1}`} />
							</a>
						))
					) : (
						<p>
							{pending
								? "Your headshots are still being created. Refresh this page in a minute or two."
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
