import { useEffect } from "react";
import { Link } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { FaPlus, FaFile } from "react-icons/fa";
import {
	getScratchResumes,
	reset,
} from "../features/scratchResumes/scratchResumeSlice";
import ScratchResumeItem from "../components/ScratchResumeItem";
import Spinner from "../components/Spinner";
import BackButton from "../components/BackButton";

function ScratchResumes() {
	const { isLoading, isError, isSuccess, scratchResumes, message } =
		useSelector((state) => state.scratchResume);

	const dispatch = useDispatch();

	useEffect(() => {
		return () => {
			if (isSuccess) {
				dispatch(reset());
			}
		};
	}, [isSuccess, dispatch]);

	useEffect(() => {
		dispatch(getScratchResumes());
	}, [dispatch]);

	if (isLoading) {
		return <Spinner />;
	}

	return (
		<div className='workspace-page'>
			<div className='site-container'>
				<BackButton
					url='/scratch-resume-dashboard'
					label='Back to Resume Builder'
				/>

				<header className='workspace-header workspace-header-row'>
					<div>
						<h1 className='workspace-title'>Saved Scratch Resumes</h1>
						<p className='workspace-subtitle'>
							Open any resume you built from scratch to review or copy it.
						</p>
					</div>
					<div className='workspace-actions'>
						<Link to='/new-scratch-resume' className='ui-btn ui-btn-primary'>
							<FaPlus aria-hidden='true' />
							<span>New Scratch Resume</span>
						</Link>
					</div>
				</header>

				{isError ? (
					<div className='ui-alert ui-alert-danger'>{message}</div>
				) : !scratchResumes || scratchResumes.length === 0 ? (
					<div className='ui-empty'>
						<div className='ui-empty-icon' aria-hidden='true'>
							<FaFile />
						</div>
						<h2>No scratch resumes yet</h2>
						<p>
							Use the guided builder to create your first structured resume from
							scratch.
						</p>
						<Link to='/new-scratch-resume' className='ui-btn ui-btn-primary'>
							<FaPlus aria-hidden='true' />
							<span>Create from Scratch</span>
						</Link>
					</div>
				) : (
					<div className='resource-list'>
						<div className='resource-list-head'>
							<div>Date</div>
							<div>Position Title</div>
							<div>Company</div>
							<div>Action</div>
						</div>
						{scratchResumes.map((scratch) => (
							<ScratchResumeItem key={scratch._id} scratch={scratch} />
						))}
					</div>
				)}
			</div>
		</div>
	);
}

export default ScratchResumes;
