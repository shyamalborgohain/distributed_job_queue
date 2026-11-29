const pool = require("../db/pool.js");
const { jobQueue } = require("../queues/jobQueue.js");

const dispatchOutboxEvents = async () => {
    const client = await pool.connect();

    try{
        const result = await client.query(
            `SELECT outbox.id AS outbox_id,
                jobs.id AS job_id,
                jobs.type AS job_type,
                jobs.payload AS job_payload,
                jobs.queue_job_id AS queue_job_id
            FROM outbox
            JOIN jobs ON jobs.id = outbox.job_id
            WHERE outbox.dispatched = FALSE
            ORDER BY outbox.id ASC
            LIMIT 10
            FOR UPDATE OF outbox SKIP LOCKED`
        );
    
        for (const event of result.rows) {
            try {
                await jobQueue.add(
                    "process-job", {
                        type: event.job_type,
                        payload: event.job_payload
                    },
                    {
                        jobId: event.queue_job_id,
                        attempts: 3,
                        backoff: {
                            type: "exponential",
                            delay: 2000
                        }
                    }
                );
                await client.query(
                    `UPDATE outbox
                    SET dispatched = TRUE
                    WHERE id = $1`,
                    [event.outbox_id]
                );
                console.log(`Outbox event ${event.outbox_id} dispatched successfully`);
            } catch (error) {
                console.error(`Failed to dispatch outbox event ${event.outbox_id}:`, error.message);
            }
        }
        await client.query("COMMIT");
    } catch (error) {
        try {
            await client.query("ROLLBACK");
        } catch (rollbackError) {
            console.error("Dispatcher rollback failed:", rollbackError.message);
        }
        throw error;
    } finally {
        client.release();
    }
};

module.exports = { dispatchOutboxEvents };