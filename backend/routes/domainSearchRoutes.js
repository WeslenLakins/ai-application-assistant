const express = require("express");
const router = express.Router();
const { domainSearch } = require("../controllers/domainSearchController");
const { protect } = require("../middleware/authMiddleware");
const { domainSearchLimiter } = require("../middleware/rateLimitMiddleware");

router.post("/", protect, domainSearchLimiter, domainSearch);

module.exports = router;
