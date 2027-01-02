import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { collection, query, where, getDocs } from "firebase/firestore";
import { getAuth, onAuthStateChanged } from "firebase/auth";
import { useSelector } from "react-redux";
import { FaPlus, FaCameraRetro } from "react-icons/fa";
import { db } from "../firebase.config";
import { toast } from "react-toastify";
import Spinner from "../components/Spinner";
import BackButton from "../components/BackButton";
import HeadshotUpgrade from "../components/HeadshotUpgrade";
import useHeadshotAccess from "../hooks/useHeadshotAccess";
import { getRequestedCount, isPartialHeadshots } from "../utils/headshotStatus";

function Headshots() {
	const [workflowRuns, setWorkflowRuns] = useState([]);
	const navigate = useNavigate();
	const auth = getAuth();
	const { user } = useSelector((state) => state.auth);
	const { checking, allowed, accessError } = useHeadshotAccess(user);

	const [authReady, setAuthReady] = useState(false);

	useEffect(() => {
		if (!allowed) return undefined;
		let cancelled = false;
		setAuthReady(false);

		// On a direct load or reload, Firebase restores the signed-in user
		// asynchronously, so wait for its first notification before deciding.
		const unsubscribe = onAuthStateChanged(
			auth,
			async (firebaseUser) => {
				if (cancelled) return;
				if (!firebaseUser) {
					setWorkflowRuns([]);
					setAuthReady(true);
					navigate("/login");
					return;
				}
				try {
					const q = query(
						collection(db, "workflowRuns"),
						where("userId", "==", firebaseUser.uid)
					);
					const querySnapshot = await getDocs(q);
					if (cancelled) return;
					const runs = querySnapshot.docs.map((doc) => ({
						id: doc.id,
						...doc.data(),
					}));
					setWorkflowRuns(runs);
				} catch (error) {
					if (cancelled) return;
					console.error("Error fetching workflow runs:", error);
					toast.error("Failed to load headshots.");
				} finally {
					if (!cancelled) setAuthReady(true);
				}
			},
			(error) => {
				if (cancelled) return;
				console.error("Error restoring Firebase session:", error);
				navigate("/login");
			}
		);

		return () => {
			cancelled = true;
			unsubscribe();
		};
	}, [auth, navigate, allowed]);

	const handleRunClick = (workflowRunId) => {
		navigate(`/headshot/${workflowRunId}`);
	};

	if (checking || (allowed && !authReady)) {
		return <Spinner />;
	}

	return (
		<div className='workspace-page'>
			<div className='site-container'>
				<BackButton url='/dashboard' label='Back to Dashboard' />

				<header className='workspace-header workspace-header-row'>
					<div>
						<div className='section-eyebrow'>AI Headshots</div>
						<h1 className='workspace-title'>My Headshots</h1>
						<p className='workspace-subtitle'>
							View and download your generated professional headshot sets.
						</p>
					</div>
					{allowed && (
						<div className='workspace-actions'>
							<Link to='/new-headshot' className='ui-btn ui-btn-primary'>
								<FaPlus aria-hidden='true' />
								<span>Generate New Headshots</span>
							</Link>
						</div>
					)}
				</header>

				{!allowed ? (
					<HeadshotUpgrade message={accessError} />
				) : workflowRuns.length === 0 ? (
					<div className='ui-empty'>
						<div className='ui-empty-icon' aria-hidden='true'>
							<FaCameraRetro />
						</div>
						<h2>No headshot sets yet</h2>
						<p>
							Upload at least 4 clear photos of yourself to generate your first
							set of professional AI headshots.
						</p>
						<Link to='/new-headshot' className='ui-btn ui-btn-primary'>
							<FaPlus aria-hidden='true' />
							<span>Generate New Headshots</span>
						</Link>
					</div>
				) : (
					<div className='resource-list'>
						<div className='resource-list-head'>
							<div>Created</div>
							<div>Headshot Set</div>
							<div>Status</div>
							<div>Action</div>
						</div>
						{workflowRuns.map((run) => {
							const requested = getRequestedCount(run, null, run.workflowRunId);
							const count = Array.isArray(run.outputUrls)
								? run.outputUrls.length
								: 0;
							const partial = isPartialHeadshots(run.status, requested, count);
							return (
								<div key={run.id} className='resource-row'>
									<div className='resource-cell-date'>
										{run.createdAt?.toDate
											? new Date(run.createdAt.toDate()).toLocaleString()
											: "—"}
									</div>
									<div className='resource-cell-title'>Headshot Set</div>
									<div className='resource-cell-sub'>
										{partial
											? `Partial set (${count}${
													requested ? ` of ${requested}` : ""
											  } generated)`
											: "Completed"}
									</div>
									<div>
										<button
											type='button'
											className='ui-btn ui-btn-secondary ui-btn-sm'
											onClick={() => handleRunClick(run.workflowRunId)}>
											View Set
										</button>
									</div>
								</div>
							);
						})}
					</div>
				)}
			</div>
		</div>
	);
}

export default Headshots;
