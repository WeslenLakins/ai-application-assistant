import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { collection, query, where, getDocs } from "firebase/firestore";
import { getAuth } from "firebase/auth";
import { useSelector } from "react-redux";
import { db } from "../firebase.config"; // Adjust this import according to where your Firebase config is initialized
import { toast } from "react-toastify";
import Spinner from "../components/Spinner";
import HeadshotUpgrade from "../components/HeadshotUpgrade";
import useHeadshotAccess from "../hooks/useHeadshotAccess";
import { getRequestedCount, isPartialHeadshots } from "../utils/headshotStatus";

function Headshots() {
	const [workflowRuns, setWorkflowRuns] = useState([]);
	const navigate = useNavigate();
	const auth = getAuth();
	const { user } = useSelector((state) => state.auth);
	const { checking, allowed, accessError } = useHeadshotAccess(user);

	useEffect(() => {
		const fetchWorkflowRuns = async () => {
			try {
				const q = query(
					collection(db, "workflowRuns"),
					where("userId", "==", auth.currentUser.uid)
				);
				const querySnapshot = await getDocs(q);
				const runs = querySnapshot.docs.map((doc) => ({
					id: doc.id,
					...doc.data(),
				}));
				setWorkflowRuns(runs);
			} catch (error) {
				console.error("Error fetching workflow runs:", error);
				toast.error("Failed to load headshots.");
			}
		};

		if (!allowed) return;

		if (auth.currentUser) {
			fetchWorkflowRuns();
		} else {
			navigate("/signin");
		}
	}, [auth.currentUser, navigate, allowed]);

	const handleRunClick = async (workflowRunId) => {
		navigate(`/headshot/${workflowRunId}`);
	};

	if (checking) {
		return <Spinner />;
	}

	if (!allowed) {
		return (
			<div className='headshots-container'>
				<h1>My Headshots</h1>
				<HeadshotUpgrade message={accessError} />
			</div>
		);
	}

	return (
		<div className='headshots-container'>
			<h1>My Headshots</h1>
			<ul className='headshots-list'>
				{workflowRuns.map((run) => (
					<li key={run.id} onClick={() => handleRunClick(run.workflowRunId)}>
						<span>Headshot Created At:</span>{" "}
						{run.createdAt?.toDate
							? new Date(run.createdAt.toDate()).toLocaleString()
							: ""}{" "}
						{isPartialHeadshots(run.status, getRequestedCount(run, null, run.workflowRunId), Array.isArray(run.outputUrls) ? run.outputUrls.length : 0)
							? "- Partial set (" + run.outputUrls.length + (getRequestedCount(run, null, run.workflowRunId) ? " of " + getRequestedCount(run, null, run.workflowRunId) : "") + " generated) "
							: ""}
						- Click to view details
					</li>
				))}
			</ul>
		</div>
	);
}

export default Headshots;
