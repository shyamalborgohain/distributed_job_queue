const { 
    createJob: createJobService,
    getJobStatus: getJobStatusService,
    getAllJobs: getAllJobsService
} = require("../services/jobService.js");
    
const { validateJob } = require("../validators/jobValidator.js");

const AppError = require("../utils/AppError.js");

const createJob = async (req, res, next) => {
    try {
        // throw new Error("Test centralized error handling");

        const idempotencyKey = req.get("Idempotency-Key");

        const validationError = validateJob(req.body);

        if (validationError) {
            // return res.status(400).json({
            //     message: validationError
            // });

            throw new AppError(validationError, 400);
        }

        const job = await createJobService(req.body, idempotencyKey, req.user.userId);

        res.status(201).json({
            message: "Job created",
            data: job
        });
    } catch (error) {
        // console.error("Error creating job:", error);

        // res.status(500).json({
        //     message: "Failed to create job"
        // });

        next(error);
    }
};

const getJobStatus = async (req, res, next) => {
    try {
        const job = await getJobStatusService(req.params.id, req.user.userId);

        if (!job) {
            // return res.status(404).json({
            //     message: "Job not found"
            // });

            throw new AppError("Job not found", 404);
        }

        res.status(200).json({
            data: job
        });
    } catch (error) {
        next(error);
    }
};

const getAllJobs = async (req, res, next) => {
    try {
        const jobs = await getAllJobsService();

        res.status(200).json({
            count: jobs.length,
            data: jobs
        });
    } catch (error) {
        next(error);
    }
};

module.exports = {
    createJob,
    getJobStatus,
    getAllJobs
};