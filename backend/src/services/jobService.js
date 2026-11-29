const { jobQueue } = require("../queues/jobQueue.js");

const pool = require("../db/pool.js");

const { isDeepStrictEqual } = require("node:util");
const AppError = require("../utils/AppError.js");

// const createJob = (jobData) => {
//     return{
//         id: Date.now(),
//         ...jobData
//     };
// };

const createJob = async (jobData, idempotencyKey) => {
    const client = await pool.connect();

    let dbJob;

    try {
        await client.query("BEGIN");

        const dbResult = await client.query(
            `WITH next_id AS (SELECT nextval(pg_get_serial_sequence('jobs', 'id')) AS id)
            INSERT INTO jobs (id, queue_job_id, type, payload, idempotency_key)
            SELECT id, 'db-' || id::TEXT, $1, $2, $3 FROM next_id
            ON CONFLICT (idempotency_key) DO NOTHING
            RETURNING *`,
            [jobData.type, jobData.payload, idempotencyKey || null]
        );

        if (dbResult.rows.length === 0) {
            await client.query("ROLLBACK");
    
            const existingJob = await pool.query(
                `SELECT * FROM jobs WHERE idempotency_key = $1`,
                [idempotencyKey]
            );
            const existing = existingJob.rows[0];
    
            if (existing.type !== jobData.type || 
                !isDeepStrictEqual(existing.payload, jobData.payload)
            ) {
                throw new AppError(
                    "Idempotency Key already used with a different request", 409
                );
            }
    
            const existingQueueJob = await jobQueue.getJob(existing.queue_job_id);
    
            return {
                id: existing.id,
                queueJobId: existing.queue_job_id,
                type: existing.type,
                payload: existing.payload,
                status: existingQueueJob
                    ? await existingQueueJob.getState()
                    : existing.status
            };
        }
        // New Job
        dbJob = dbResult.rows[0];
        // Create outbox event within the same transaction
        await client.query(
            `INSERT INTO outbox (job_id) VALUES ($1)`,
            [dbJob.id]
        );
        await client.query("COMMIT");
    } catch (error) {
        try {
            await client.query("ROLLBACK");
        } catch (rollbackError) {
            console.error("Rollback failed:", rollbackError.message)
        }
        throw error;
    } finally {
        client.release();
    }

    // Add job to BullMQ
    // let job;
    
    // try {
    //     // throw new Error("Simulated Redis insertion failure");

    //     job = await jobQueue.add("process-job", jobData, {
    //         jobId: `db-${dbJob.id}`,
    //         attempts: 3,
    //         backoff: {
    //             type: "exponential",
    //             delay: 2000
    //         }
    //     });
    // } catch (error) {
    //     try {
    //         await pool.query(
    //             `DELETE FROM jobs WHERE id = $1`,
    //             [dbJob.id]
    //         );
    //     } catch (cleanupError) {
    //         console.error("Failed to clean up DB job:", cleanupError.message);
    //     }
    //     throw error;
    // }

    return {
        id: dbJob.id,
        queueJobId: dbJob.queue_job_id,
        type: jobData.type,
        payload: jobData.payload,
        status: "waiting"
    };
};

const getJobStatus = async (jobID) => {
    const queueJobId = `db-${jobId}`;

    const job = await jobQueue.getJob(queueJobID);

    // Job already exists in Redis
    if (job) {
        const status = await job.getState();
    
        return {
            id: job.id,
            status: status,
            data: job.data,
            result: job.returnvalue,
            attemptsMade: job.attemptsMade,
            failedReason: status === "failed" ? job.failedReason: null
        };
    }
    // Job may still be waiting for Outbox Dispatcher
    const dbResult = await pool.query(
        `SELECT * FROM jobs WHERE id = $1`,
        [JobID]
    );
    if (dbResult.rows.length === 0) {
        return null;
    }
    const dbJob = dbResult.rows[0];

    return {
        id: dbJob.queue_job_id,
        status: dbJob.status,
        data: {
            type: dbJob.type,
            payload: dbJob.payload
        },
        result: null,
        attemptsMade: dbJob.attempts,
        failedReason: dbJob.failed_reason
    };

};

module.exports = {
    createJob,
    getJobStatus
};