const express = require("express");
const authenticateToken = require("../middleware/authMiddleware.js");
const authorizeRoles = require("../middleware/authorizeRoles.js");

const { createJob, getJobStatus, getAllJobs } = require("../controllers/jobController.js");

const router = express.Router();

router.use(authenticateToken);

// router.post("/", (req, res) => {
//     res.json({
//         message: "Job received",
//         data: req.body
//     });
// });

// Create a new job
router.post("/", createJob);

router.get("/admin/all", authorizeRoles("admin"), getAllJobs);

// Get job status by ID
router.get("/:id", getJobStatus);

module.exports = router;