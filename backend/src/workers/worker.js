const { Worker } = require("bullmq");

const pool = require("../db/pool.js");

const retryDbQuery = require("../utils/retryDbQuery");

const worker = new Worker(
    "job-queue",
    async(job) => {
        console.log(`Processing job ${job.id}`);
        // console.log("Job data:", job.data);
        console.log(`Attempts: ${job.attemptsMade + 1}`);

        if (job.data.payload.simulateFailure && job.attemptsMade < 2) {
            console.log("Simulating job failure...");
            throw new Error("Temporary processing failure");
        }

        console.log(`Sending email to ${job.data.payload.to}`);      // simulate processing an email job

        // await new Promise(resolve => setTimeout(resolve, 5000));

        console.log(`Finished job ${job.id}`);

        return {
            success: true,
            message: "Emailed send successfully"
        };
    },
    {
        connection: {
            host: "127.0.0.1",
            port: 6379
        },
        concurrency: 3
    }
);

worker.on("ready", () => {
    console.log("Worker connected to Redis and ready!");
});

worker.on("active", async(job) => {
    console.log(`Job ${job.id} is active`);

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
            console.log(`Skipping active DB update for job ${job.id} (already in a terminal state or row missing)`);
        } else {
            console.log(`Postgres updated for job ${job.id}`);
        }
        // console.log(`PostgreSQL updated for active job ${job.id}. Rows affected: ${dbResult.rowCount}`);
    } catch (error) {
        console.error(`Failed to update PostgreSQL for active job ${job.id} after retries:`, error.message);
    }
});

worker.on("completed", async(job, result) => {
    console.log(`Job ${job.id} completed`);
    console.log("Result:", result);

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
            
        console.log(`Postgres updated for job ${job.id}. Rows affected: ${dbResult.rowCount}`);
    } catch (error) {
        console.error(`Failed to update PostgreSQL for job ${job.id} after retries:`, error.message);
    }
});

worker.on("failed", async(job, error)  => {
    console.log(`Job ${job.id} failed:`, error.message);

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
        console.log(`PostgreSQl updated for failed job ${job.id}. Rows affected: ${dbResult.rowCount}`);
    } catch (dbError) {
        console.error(`Failed to update PostgreSQL for failed job ${job.id} after retries:`, dbError.message);
    }
});

worker.on("error", (error) => {
    console.error("Worker error:", error)
});

console.log("Worker is starting...")

let shuttingDown = false;

const shutdown = async (signal) => {
    if (shuttingDown) return;

    shuttingDown = true;

    console.log(`${signal} received. Shutting down worker...`);

    await worker.close();

    console.log("Worker closed gracefully.");
    process.exit(0);
};

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));