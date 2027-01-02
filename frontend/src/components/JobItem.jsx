import { Link } from "react-router-dom";

function JobItem({ job }) {
	return (
		<div className='resource-row'>
			<div className='resource-cell-date'>
				{new Date(job.createdAt).toLocaleDateString("en-US", {
					year: "numeric",
					month: "short",
					day: "numeric",
				})}
			</div>
			<div className='resource-cell-title'>{job.jobTitle || "Untitled Role"}</div>
			<div className='resource-cell-sub'>{job.company || "—"}</div>
			<div>
				<Link
					to={`/job/${job._id}`}
					className='ui-btn ui-btn-secondary ui-btn-sm'>
					View
				</Link>
			</div>
		</div>
	);
}

export default JobItem;
