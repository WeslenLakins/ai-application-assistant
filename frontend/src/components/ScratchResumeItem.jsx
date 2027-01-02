import React from "react";
import { Link } from "react-router-dom";

const ScratchResumeItem = ({ scratch }) => {
	return (
		<div className='resource-row'>
			<div className='resource-cell-date'>
				{new Date(scratch.createdAt).toLocaleDateString("en-US", {
					year: "numeric",
					month: "short",
					day: "numeric",
				})}
			</div>
			<div className='resource-cell-title'>
				{scratch.jobTitle || "Untitled Resume"}
			</div>
			<div className='resource-cell-sub'>{scratch.company || "—"}</div>
			<div>
				<Link
					to={`/scratch-resume/${scratch._id}`}
					className='ui-btn ui-btn-secondary ui-btn-sm'>
					View
				</Link>
			</div>
		</div>
	);
};

export default ScratchResumeItem;
