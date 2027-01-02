import { FaArrowLeft } from "react-icons/fa";
import { Link } from "react-router-dom";

const BackButton = ({ url, label = "Back" }) => {
	return (
		<Link to={url} className='back-link'>
			<FaArrowLeft aria-hidden='true' size={12} />
			<span>{label}</span>
		</Link>
	);
};

export default BackButton;
