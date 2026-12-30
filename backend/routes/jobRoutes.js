const express = require("express");
const { withDocumentErrors } = require("../middleware/documentErrorMiddleware");
const router = express.Router();
const {
  getJobs,
  getJob,
  createJob,
  deleteJob,
  updateJob,
} = require("../controllers/jobController");

const {
  protect,
  subscriptionProtect,
} = require("../middleware/authMiddleware");

router
  .route("/")
  .get(withDocumentErrors(protect), getJobs)
  .post(withDocumentErrors(protect), withDocumentErrors(subscriptionProtect), createJob);

router
  .route("/:id")
  .get(withDocumentErrors(protect), getJob)
  .delete(withDocumentErrors(protect), deleteJob)
  .put(withDocumentErrors(protect), updateJob);

module.exports = router;
