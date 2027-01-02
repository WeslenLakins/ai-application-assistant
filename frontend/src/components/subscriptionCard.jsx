import { FaCheck } from "react-icons/fa";
import Swal from "sweetalert2";

const INDIVIDUAL_FEATURES = [
	"Unlimited tailored cover letters",
	"Resume revision & scratch resume builder",
	"Live voice AI interview practice & scorecards",
	"Company contact search & AI outreach drafts",
	"Professional AI headshot generation",
	"Cancel anytime in one click",
];

const ENTERPRISE_FEATURES = [
	"Everything included in Individual",
	"Business AI Screening Agent with shareable candidate links",
	"Automated live voice first-round candidate interviews",
	"Candidate scorecards, transcripts & advance recommendations",
	"Cancel anytime with no long-term contract",
];

const SubscriptionCard = (props) => {
	const { product, handleOnClick, subscription, handleCancel, togglePopup } =
		props;

	const formatDate = (unixDate) => {
		const fDate = new Date(unixDate * 1000);
		return fDate.toLocaleDateString("en-US", {
			weekday: "long",
			year: "numeric",
			month: "long",
			day: "numeric",
		});
	};

	const showSweetAlert = () => {
		Swal.fire({
			title: "Cancel subscription?",
			text: "You will keep access through the end of your current billing period.",
			icon: "warning",
			showCancelButton: true,
			confirmButtonText: "Yes, Cancel",
			cancelButtonText: "Keep Plan",
			customClass: {
				confirmButton: "ui-btn ui-btn-danger-outline",
				cancelButton: "ui-btn ui-btn-primary",
			},
			buttonsStyling: false,
		}).then((result) => {
			if (result.isConfirmed) {
				handleCancel();
				togglePopup();
				Swal.fire(
					"Cancelled",
					"Your subscription has been scheduled for cancellation.",
					"success"
				);
			}
		});
	};

	const rawName = subscription ? subscription.product.name : product.name;
	const isIndividual = /individual/i.test(rawName || "");
	const displayName = isIndividual
		? "Individual"
		: /enterprise/i.test(rawName || "")
		? "Enterprise"
		: rawName;

	const description = subscription
		? subscription.product.description
		: product.description;

	const amount = subscription
		? (subscription.product.amount / 100).toFixed(2)
		: (product.price[0].unit_amount / 100).toFixed(2);

	const rawInterval = product
		? product.price[0].recurring.interval
		: subscription.product.interval;
	const intervalLabel = rawInterval === "month" ? "/month" : `/${rawInterval}`;

	const features = isIndividual ? INDIVIDUAL_FEATURES : ENTERPRISE_FEATURES;

	const renewalPrefix = subscription
		? subscription.cancel_at_period_end
			? "Expires"
			: subscription.status === "trialing"
			? "Trial ends"
			: subscription.status === "active"
			? "Renews"
			: "Expires"
		: "";

	return (
		<div
			className={`pricing-card ${
				!subscription && isIndividual ? "is-featured" : ""
			}`}>
			<div className='pricing-card-top'>
				<h2 className='pricing-card-name'>{displayName}</h2>
				{subscription ? (
					<span
						className={`pricing-pill ${
							subscription.status === "trialing"
								? "pricing-pill-trialing"
								: "pricing-pill-active"
						}`}>
						{subscription.status}
					</span>
				) : isIndividual ? (
					<span className='pricing-pill'>Most Popular</span>
				) : (
					<span className='pricing-pill'>Recruiters &amp; Teams</span>
				)}
			</div>

			{description && <p className='pricing-card-desc'>{description}</p>}

			<div className='pricing-amount-row'>
				<span className='pricing-amount'>${amount}</span>
				<span className='pricing-interval'>{intervalLabel}</span>
			</div>

			{subscription && (
				<div className='subscription-renewal'>
					{renewalPrefix} on {formatDate(subscription.current_period_end)}
				</div>
			)}

			<ul className='pricing-feature-list'>
				{features.map((item) => (
					<li key={item}>
						<FaCheck aria-hidden='true' />
						<span>{item}</span>
					</li>
				))}
			</ul>

			<div className='pricing-card-actions'>
				{subscription ? (
					<button
						type='button'
						className='ui-btn ui-btn-danger-outline ui-btn-full'
						onClick={showSweetAlert}
						disabled={subscription.cancel_at_period_end}>
						{subscription.cancel_at_period_end
							? "Cancellation Scheduled"
							: "Cancel Subscription"}
					</button>
				) : (
					<>
						<button
							type='button'
							className={`ui-btn ui-btn-full ${
								isIndividual ? "ui-btn-primary" : "ui-btn-secondary"
							}`}
							onClick={() => handleOnClick("", product.price[0].id)}>
							Subscribe Now
						</button>
						<button
							type='button'
							className='ui-btn ui-btn-ghost ui-btn-full'
							onClick={() => handleOnClick("trial", product.price[0].id)}>
							Start Free Trial
						</button>
					</>
				)}
			</div>
		</div>
	);
};

export default SubscriptionCard;
