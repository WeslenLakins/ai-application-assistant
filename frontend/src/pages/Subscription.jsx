import React, { useEffect, useState } from "react";
import {
	getSubscriptionProducts,
	getSubscriptions,
	createSubscription,
	cancelSubscription,
} from "../features/subscription/subscriptionSlice";
import { useDispatch, useSelector } from "react-redux";
import Spinner from "../components/Spinner";
import { toast } from "react-toastify";
import PaymentCard from "../components/PaymentCard";
import SubscriptionCard from "../components/subscriptionCard";

const Subscription = () => {
	const {
		products,
		isLoading,
		isSuccess,
		url,
		isError,
		message,
		subscription,
	} = useSelector((state) => state.subscription);
	const dispatch = useDispatch();
	const [params, setParams] = useState();
	const [isPopupVisible, setPopupVisibility] = useState(false);

	const togglePopup = () => {
		setPopupVisibility(!isPopupVisible);
	};

	const handleSubscription = (type, id) => {
		const payload = {
			priceId: id,
			successUrl: `${window.location.href}/?status=success`,
			cancelUrl: `${window.location.href}/?status=cancel`,
		};
		if (type) {
			payload.type = type;
		}
		dispatch(createSubscription(payload));
	};

	const handleCancelSubscription = () => {
		if (!subscription.cancel_at_period_end) {
			dispatch(cancelSubscription({ subscriptionId: subscription.id }));
		}
	};

	useEffect(() => {
		if (Object.keys(subscription).length <= 0) {
			dispatch(getSubscriptions());
		}
	}, [dispatch, subscription]);

	useEffect(() => {
		const urlParams = new URLSearchParams(document.location.search);
		if (urlParams && urlParams.get("status")) {
			setParams({
				status: urlParams.get("status"),
				paymentId: urlParams.get("id"),
			});
		}
	}, []);

	useEffect(() => {
		if (isError) {
			toast.error(message);
		}
	}, [isError, message]);

	useEffect(() => {
		if (isSuccess && Object.keys(subscription).length <= 1) {
			dispatch(getSubscriptionProducts());
		}
	}, [dispatch, isSuccess, subscription]);

	useEffect(() => {
		if (Object.keys(url).length > 0) {
			window.open(url.url, "_self");
		}
	}, [url]);

	if (isLoading) {
		return <Spinner />;
	}

	const hasActiveSubscription = Object.keys(subscription).length > 1;

	return (
		<div className='subscription-page'>
			<div className='site-container'>
				<div className='section-header'>
					<div className='section-eyebrow'>Subscription &amp; Billing</div>
					<h1 className='section-title'>
						{hasActiveSubscription
							? "Manage your subscription"
							: "Choose the plan that fits your search"}
					</h1>
					<p className='section-subtitle'>
						{hasActiveSubscription
							? "Review your active plan details or update your billing preferences anytime."
							: "Unlock unlimited cover letters, resume tools, networking contact search with AI outreach drafts, and professional headshots."}
					</p>
				</div>

				{params ? (
					<PaymentCard params={params} />
				) : hasActiveSubscription ? (
					<div className='pricing-grid pricing-grid-single'>
						<SubscriptionCard
							subscription={subscription}
							handleCancel={handleCancelSubscription}
							togglePopup={togglePopup}
						/>
					</div>
				) : (
					<>
						<div className='pricing-grid'>
							{products.map((product) => (
								<SubscriptionCard
									key={product.id || product.name}
									product={product}
									handleOnClick={handleSubscription}
									togglePopup={togglePopup}
								/>
							))}
						</div>
						<p className='pricing-footnote'>
							Secure checkout powered by Stripe. Cancel anytime in one click.
						</p>
					</>
				)}
			</div>
		</div>
	);
};

export default Subscription;
