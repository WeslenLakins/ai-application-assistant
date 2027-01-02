import { FaCheckCircle, FaTimesCircle } from "react-icons/fa";
import { useNavigate } from "react-router-dom";

const PaymentCard = ({ params }) => {
	const { status } = params;
	const navigate = useNavigate();
	const isSuccess = status === "success";

	return (
		<div className='payment-status-card'>
			<div
				className={`payment-status-icon ${
					isSuccess ? "is-success" : "is-error"
				}`}
				aria-hidden='true'>
				{isSuccess ? <FaCheckCircle /> : <FaTimesCircle />}
			</div>
			<h2>
				{isSuccess ? "Subscription confirmed" : "Checkout not completed"}
			</h2>
			<p>
				{isSuccess
					? "You have successfully subscribed to AI Application Assistant. All tools are now unlocked in your workspace."
					: "Your payment was cancelled or could not be completed. You can try again anytime."}
			</p>
			<div className='payment-status-actions'>
				{isSuccess && (
					<button
						type='button'
						className='ui-btn ui-btn-primary'
						onClick={() => navigate("/dashboard")}>
						Go to Dashboard
					</button>
				)}
				<button
					type='button'
					className={`ui-btn ${
						isSuccess ? "ui-btn-secondary" : "ui-btn-primary"
					}`}
					onClick={() => {
						navigate("/subscription");
						navigate(0);
					}}>
					Back to Subscription
				</button>
			</div>
		</div>
	);
};

export default PaymentCard;
