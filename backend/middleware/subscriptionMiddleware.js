const expressAsyncHandler = require("express-async-handler");
const Subscription = require("../models/subscriptionModel");

// Same definition of an active subscription used by the cover letter limit
// (subscriptionProtect) and GET /api/subscription: status active or trialing,
// and the current billing period has not ended.
const findActiveSubscription = (userId) =>
	Subscription.findOne({
		$and: [
			{ userId },
			{
				$or: [
					{ subscriptionStatus: "active" },
					{ subscriptionStatus: "trialing" },
				],
			},
			{ endDate: { $gte: new Date() } },
		],
	}).select({ _id: 1 });

// Connect Pro (contact search and outreach drafts) is for subscribers.
// Admins may use it without a subscription.
const hasNetworkingAccess = async (user) => {
	if (!user) return false;
	if (user.isAdmin) return true;
	const sub = await findActiveSubscription(user._id);
	return Boolean(sub);
};

const requireNetworkingAccess = expressAsyncHandler(async (req, res, next) => {
	if (await hasNetworkingAccess(req.user)) {
		return next();
	}
	return res.status(402).json({
		message:
			"Connect Pro requires an active subscription. Please subscribe to search contacts and draft outreach emails.",
	});
});


// Headshot generation is for subscribers. Admins may use it without a
// subscription. Uses the same access rule as Connect Pro.
const requireHeadshotAccess = expressAsyncHandler(async (req, res, next) => {
	if (await hasNetworkingAccess(req.user)) {
		return next();
	}
	return res.status(402).json({
		message:
			"Headshots require an active subscription. Please subscribe to generate professional headshots.",
	});
});

module.exports = { findActiveSubscription, hasNetworkingAccess, requireNetworkingAccess, requireHeadshotAccess };
