import { Link } from "react-router-dom";
import { FaLock } from "react-icons/fa";

function HeadshotUpgrade({ message }) {
	return (
		<section className='upgrade-card'>
			<div className='upgrade-card-icon' aria-hidden='true'>
				<FaLock />
			</div>
			<h2>Professional headshots are included with a subscription</h2>
			<p>
				{message ||
					"Subscribe to turn your photos into studio-style professional headshots with AI."}
			</p>
			<Link to='/subscription' className='ui-btn ui-btn-primary ui-btn-lg'>
				View subscription options
			</Link>
		</section>
	);
}

export default HeadshotUpgrade;
