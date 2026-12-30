const express = require("express");
const router = express.Router();
const {
	getAccess,
	createDraft,
	getDrafts,
	deleteDraft,
} = require("../controllers/outreachController");
const { protect } = require("../middleware/authMiddleware");
const { requireNetworkingAccess } = require("../middleware/subscriptionMiddleware");
const { outreachLimiter } = require("../middleware/rateLimitMiddleware");

router.get("/access", protect, getAccess);

router
	.route("/")
	.get(protect, requireNetworkingAccess, getDrafts)
	.post(protect, requireNetworkingAccess, outreachLimiter, createDraft);

router.delete("/:id", protect, requireNetworkingAccess, deleteDraft);

module.exports = router;
