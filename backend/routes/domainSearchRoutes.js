const express = require("express");
const router = express.Router();
const { domainSearch } = require("../controllers/domainSearchController");
const { protect } = require("../middleware/authMiddleware");
const { domainSearchLimiter } = require("../middleware/rateLimitMiddleware");
const { requireNetworkingAccess } = require("../middleware/subscriptionMiddleware");

router.post("/", protect, requireNetworkingAccess, domainSearchLimiter, domainSearch);

module.exports = router;
