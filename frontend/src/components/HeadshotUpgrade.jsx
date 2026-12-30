import { Link } from "react-router-dom";

// Shown when the signed-in user has no active subscription. Same pattern as
// the Connect Pro upgrade prompt on the Networking Pro page.
function HeadshotUpgrade({ message }) {
	return (
		<section className='networking-upgrade'>
			<h2>Professional headshots are included with a subscription</h2>
			<p>
				{message ||
					"Subscribe to turn your photos into professional headshots with AI."}
			</p>
			<Link to='/subscription' className='btn btn-block'>
				View subscription options
			</Link>
		</section>
	);
}

export default HeadshotUpgrade;
