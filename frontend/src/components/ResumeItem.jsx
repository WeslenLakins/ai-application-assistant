import { Link } from "react-router-dom";

function ResumeItem({ resume }) {
	return (
		<div className='resource-row'>
			<div className='resource-cell-date'>
				{new Date(resume.createdAt).toLocaleDateString("en-US", {
					year: "numeric",
					month: "short",
					day: "numeric",
				})}
			</div>
			<div className='resource-cell-title'>
				{resume.jobTitle || "Untitled Resume"}
			</div>
			<div className='resource-cell-sub'>{resume.company || "—"}</div>
			<div>
				<Link
					to={`/resume/${resume._id}`}
					className='ui-btn ui-btn-secondary ui-btn-sm'>
					View
				</Link>
			</div>
		</div>
	);
}

export default ResumeItem;
