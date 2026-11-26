const { jobQueue } = require("../queues/jobQueue.js");

const pool = require("../db/pool.js");

// const createJob = (jobData) => {
//     return{
//         id: Date.now(),
//         ...jobData
//     };
// };

const createJob = async (jobData) => {
    const dbResult = await pool.query(
        `INSERT INTO jobs (type, payload)
        VALUES($1, $2)
        RETURNING *`,
        [jobData.type, jobData.payload]
    );

    const dbJob = dbResult.rows[0];

    const job = await jobQueue.add("process-job", jobData, {
        attempts: 3,
        backoff: {
            type: "exponential",
            delay: 2000
        }
    });

    await pool.query(
        `UPDATE jobs
        SET queue_job_id = $1,
            updated_at = NOW()
        WHERE id = $2`,
        [job.id, dbJob.id]
    );

    return {
        id: dbJob.id,
        queueJobId: job.id,
        type: jobData.type,
        payload: jobData.payload,
        status: "waiting"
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