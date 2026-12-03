const express = require("express");

const jobRoutes = require("./routes/jobRoutes.js");

const authRoutes = require("./routes/authRoutes.js");

const {jobQueue } = require("./queues/jobQueue.js")

const errorHandler = require("./middleware/errorHandler.js");

const pool = require("./db/pool.js");

const { dispatchOutboxEvents } = require("./services/outboxDispatcher.js");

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
            console.error("Outbox dispatch error:", error.message);
        } finally {
            dispatcherRunning = false;
            activeDispatcherPromise = null;
        }
    })();
    return activeDispatcherPromise;
};

const server = app.listen(PORT, () => {
    console.log(`Server running on PORT ${PORT}`);

    dispatcherInterval = setInterval(runDispatcherCycle, 2000);
});

let shuttingDown = false;

const shutdown = async (signal) => {
    const timeout = setTimeout(() => {
        console.error("Shutdown timed out. Forcing exit.");
        process.exit(1);
    }, SHUTDOWN_TIMEOUT);

    if (shuttingDown) return;

    shuttingDown = true;

    console.log(`${signal} received. Shutting down server...`);

    clearInterval(dispatcherInterval);

    if (activeDispatcherPromise) {
        console.log("Waiting for active dispatcher cycle...");
        await activeDispatcherPromise;
    }
    server.close(async () => {
        console.log("HTTP server closed.");

        await jobQueue.close();
        console.log("BullMQ queue closed.");

        await pool.end();
        console.log("Database pool closed.");

        clearTimeout(timeout);
        process.exit(0);
    });
};

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));