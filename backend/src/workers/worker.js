const { Worker } = require("bullmq");

const pool = require("../db/pool.js");

const retryDbQuery = require("../utils/retryDbQuery");

const logger = require("../utils/logger.js");

const worker = new Worker(
    "job-queue",
    async(job) => {
        logger.info(`Processing job ${job.id}`);
        // console.log("Job data:", job.data);
        logger.info(`Attempts: ${job.attemptsMade + 1}`);

        if (job.data.payload.simulateFailure && job.attemptsMade < 2) {
            logger.info("Simulating job failure...");
            throw new Error("Temporary processing failure");
        }

        logger.info(`Sending email to ${job.data.payload.to}`);      // simulate processing an email job

        // await new Promise(resolve => setTimeout(resolve, 5000));

        logger.info(`Finished job ${job.id}`);

        return {
            success: true,
            message: "Emailed send successfully"
        };
    },
    {
        connection: {
            host: process.env.REDIS_HOST || "127.0.0.1",
            port: Number(process.env.REDIS_PORT) || 6379
        },
        concurrency: 3
    }
);

worker.on("ready", () => {
    logger.info("Worker connected to Redis and ready!");
});

worker.on("active", async(job) => {
    logger.info(`Job ${job.id} is active`);

    try {
        const dbResult = await retryDbQuery(
            (params) => pool.query(
            `UPDATE jobs
            SET status = $1,
                updated_at = NOW()
            WHERE queue_job_id = $2
                AND status NOT IN ('completed', 'failed')`,
            params),
            ["active", job.id]
        );

        if (dbResult.rowCount === 0) {
            logger.info(`Skipping active DB update for job ${job.id} (already in a terminal state or row missing)`);
        } else {
            logger.info(`Postgres updated for job ${job.id}`);
        }
        // console.log(`PostgreSQL updated for active job ${job.id}. Rows affected: ${dbResult.rowCount}`);
    } catch (error) {
        logger.error({ err: error}, `Failed to update PostgreSQL for active job ${job.id} after retries`);
    }
});

worker.on("completed", async(job, result) => {
    logger.info(`Job ${job.id} completed`);
    logger.info({ jobId: job.id, result }, "Job result");

    try {
        const dbResult = await retryDbQuery(
            (params) => pool.query(
                `UPDATE jobs
                SET status = $1,
                    attempts = $2,
                    failed_reason = NULL,
                    updated_at = NOW()
                WHERE queue_job_id = $3`,
                params),
                ["completed", job.attemptsMade, job.id]
            );
            
        logger.info(`Postgres updated for job ${job.id}. Rows affected: ${dbResult.rowCount}`);
    } catch (error) {
        logger.error({ err: error }, `Failed to update PostgreSQL for job ${job.id} after retries`);
    }
});

worker.on("failed", async(job, error)  => {
    logger.error({ err: error, jobId: job.id, }, "Job failed");

    try {
        const state = await job.getState();

        const dbResult = await retryDbQuery(
            (params) => pool.query(
            `UPDATE jobs
            SET status = $1,
                attempts = $2,
                failed_reason = $3,
                updated_at = NOW()
            WHERE queue_job_id = $4`,
            params),
        [state, job.attemptsMade, error.message, job.id]
        );
        logger.info(`PostgreSQL updated for failed job ${job.id}. Rows affected: ${dbResult.rowCount}`);
    } catch (dbError) {
        logger.error({ err: dbError, jobId: job.id}, "Failed to update PostgreSQL for failed job after retries");
    }
});

worker.on("error", (error) => {
    logger.error({ err: error}, "Worker error")
});

logger.info("Worker is starting...")

let shuttingDown = false;

const shutdown = async (signal) => {
    if (shuttingDown) return;

    shuttingDown = true;

    logger.info(`${signal} received. Shutting down worker...`);

    await worker.close();

    logger.info("Worker closed gracefully.");
    process.exit(0);
};

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));