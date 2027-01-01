const express = require("express");

const jobRoutes = require("./routes/jobRoutes.js");

const authRoutes = require("./routes/authRoutes.js");

const {jobQueue } = require("./queues/jobQueue.js")

const errorHandler = require("./middleware/errorHandler.js");

const pool = require("./db/pool.js");

const { dispatchOutboxEvents } = require("./services/outboxDispatcher.js");

const logger = require("./utils/logger.js");

const app = express();

const PORT = 3000;

app.use(express.json());

app.get("/api/health", (req, res) => {
    res.json({
        status: "ok"
    });
});

app.use("/api/jobs", jobRoutes);
app.use("/api/auth", authRoutes);

app.use(errorHandler);

let dispatcherRunning = false;
let dispatcherInterval;
let activeDispatcherPromise = null;
const SHUTDOWN_TIMEOUT = 10000;

const runDispatcherCycle = () => {
    if (dispatcherRunning) return;

    dispatcherRunning = true;

    activeDispatcherPromise = (async () => {
        try {
            // await new Promise((resolve) => setTimeout(resolve, 5000));

            await dispatchOutboxEvents();
        } catch (error) {
            logger.error({ err: error }, "Outbox dispatch error");
        } finally {
            dispatcherRunning = false;
            activeDispatcherPromise = null;
        }
    })();
    return activeDispatcherPromise;
};

const server = app.listen(PORT, () => {
    logger.info(`Server running on PORT ${PORT}`);

    dispatcherInterval = setInterval(runDispatcherCycle, 2000);
});

let shuttingDown = false;

const shutdown = async (signal) => {
    if (shuttingDown) return;

    shuttingDown = true;
    
    const timeout = setTimeout(() => {
        logger.error("Shutdown timed out. Forcing exit.");
        process.exit(1);
    }, SHUTDOWN_TIMEOUT);


    logger.info(`${signal} received. Shutting down server...`);

    clearInterval(dispatcherInterval);

    if (activeDispatcherPromise) {
        logger.info("Waiting for active dispatcher cycle...");
        await activeDispatcherPromise;
    }
    server.close(async () => {
        logger.info("HTTP server closed.");

        await jobQueue.close();
        logger.info("BullMQ queue closed.");

        await pool.end();
        logger.info("Database pool closed.");

        clearTimeout(timeout);
        process.exit(0);
    });
};

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));