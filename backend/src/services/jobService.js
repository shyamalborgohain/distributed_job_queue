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
    const dbResult = await pool.query(
        `WITH next_id AS (SELECT nextval(pg_get_serial_sequence('jobs', 'id')) AS id)
        INSERT INTO jobs (id, queue_job_id, type, payload, idempotency_key)
        SELECT id, 'db-' || id::TEXT, $1, $2, $3 FROM next_id
        ON CONFLICT (idempotency_key) DO NOTHING
        RETURNING *`,
        [jobData.type, jobData.payload, idempotencyKey || null]
    );

    // If a new DB row was inserted
    if (dbResult.rows.length === 0) {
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

        return {
            id: existing.id,
            queueJobId: existing.queue_job_id,
            type: existing.type,
            payload: existing.payload,
            status: existing.status
        };
    }

    const dbJob = dbResult.rows[0];

    // BullMQ ID will match the PostgreSQL ID
    // await pool.query(
    //     `UPDATE jobs
    //     SET queue_job_id = $1,
    //         updated_at = NOW()
    //     WHERE id = $2`,
    //     [String(dbJob.id), dbJob.id]
    // );

    let job;
    
    try {
        // throw new Error("Simulated Redis insertion failure");

        job = await jobQueue.add("process-job", jobData, {
            jobId: `db-${dbJob.id}`,
            attempts: 3,
            backoff: {
                type: "exponential",
                delay: 2000
            }
        });
    } catch (error) {
        try {
            await pool.query(
                `DELETE FROM jobs WHERE id = $1`,
                [dbJob.id]
            );
        } catch (cleanupError) {
            console.error("Failed to clean up DB job:", cleanupError.message);
        }
        throw error;
    }

    // await pool.query(
    //     `UPDATE jobs
    //     SET queue_job_id = $1,
    //         updated_at = NOW()
    //     WHERE id = $2`,
    //     [job.id, dbJob.id]
    // );

    return {
        id: dbJob.id,
        queueJobId: job.id,
        type: jobData.type,
        payload: jobData.payload,
        status: await job.getState()
    };
};

const getJobStatus = async (jobID) => {
    const job = await jobQueue.getJob(jobID);

    if (!job) {
        return null;
    }

    const status = await job.getState();

    return {
        id: job.id,
        status: status,
        data: job.data,
        result: job.returnvalue,
        attemptsMade: job.attemptsMade,
        failedReason: status === "failed" ? job.failedReason: null
    };
};

module.exports = {
    createJob,
    getJobStatus
};