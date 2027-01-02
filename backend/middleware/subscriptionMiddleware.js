const expressAsyncHandler = require("express-async-handler");
const Subscription = require("../models/subscriptionModel");

// Live Stripe Price IDs for AI Application Assistant plans.
// Can be extended or overridden via comma-separated env vars.
const DEFAULT_INDIVIDUAL_PRICE_IDS = ["price_1O8mdbIk6DJgRlZPCaCUn3kj"];
const DEFAULT_ENTERPRISE_PRICE_IDS = ["price_1OFqWAIk6DJgRlZPLVEWLscp"];

const parsePriceIdList = (envValue, fallback) => {
	if (!envValue || typeof envValue !== "string") {
		return fallback;
	}
	const parsed = envValue
		.split(",")
		.map((s) => s.trim())
		.filter(Boolean);
	return parsed.length > 0 ? parsed : fallback;
};

const getIndividualPriceIds = () =>
	parsePriceIdList(process.env.STRIPE_INDIVIDUAL_PRICE_IDS, DEFAULT_INDIVIDUAL_PRICE_IDS);

const getEnterprisePriceIds = () =>
	parsePriceIdList(process.env.STRIPE_ENTERPRISE_PRICE_IDS, DEFAULT_ENTERPRISE_PRICE_IDS);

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
	}).select({ _id: 1, priceId: 1, subscriptionStatus: 1, endDate: 1 });

// Resolves a subscription document to "free", "individual", or "enterprise".
// Unknown/legacy active priceIds default to "individual" (never accidentally granting enterprise).
const resolveSubscriptionTier = (sub) => {
	if (!sub) return "free";
	const enterpriseIds = getEnterprisePriceIds();
	if (sub.priceId && enterpriseIds.includes(sub.priceId)) {
		return "enterprise";
	}
	return "individual";
};

// Returns "none" | "free" | "individual" | "enterprise" | "admin".
const getUserAccessTier = async (user) => {
	if (!user) return "none";
	if (user.isAdmin) return "admin";
	const sub = await findActiveSubscription(user._id);
	return resolveSubscriptionTier(sub);
};

const tierMeetsRequirement = (actualTier, requiredTier = "individual") => {
	if (actualTier === "admin") return true;
	if (requiredTier === "enterprise") {
		return actualTier === "enterprise";
	}
	return actualTier === "individual" || actualTier === "enterprise";
};

// Generic subscription tier middleware:
// - tier: "individual" (allows Individual $6.99/mo, Enterprise $25.99/mo, or Admin)
// - tier: "enterprise" (allows Enterprise $25.99/mo or Admin)
const requireSubscription = ({
	tier = "individual",
	featureName = "This feature",
} = {}) =>
	expressAsyncHandler(async (req, res, next) => {
		if (!req.user) {
			return res.status(401).json({ message: "Not authorized" });
		}
		const currentTier = await getUserAccessTier(req.user);
		if (tierMeetsRequirement(currentTier, tier)) {
			req.subscriptionTier = currentTier;
			return next();
		}

		const message =
			tier === "enterprise"
				? `${featureName} requires an Enterprise subscription ($25.99/mo). Please upgrade your plan to continue.`
				: `${featureName} requires an active subscription ($6.99/mo Individual or $25.99/mo Enterprise). Please subscribe to continue.`;

		return res.status(402).json({
			message,
			requiredTier: tier,
			currentTier,
		});
	});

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

module.exports = {
	DEFAULT_INDIVIDUAL_PRICE_IDS,
	DEFAULT_ENTERPRISE_PRICE_IDS,
	getIndividualPriceIds,
	getEnterprisePriceIds,
	findActiveSubscription,
	resolveSubscriptionTier,
	getUserAccessTier,
	tierMeetsRequirement,
	requireSubscription,
	hasNetworkingAccess,
	requireNetworkingAccess,
	requireHeadshotAccess,
};
