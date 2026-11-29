const express = require("express");

const jobRoutes = require("./routes/jobRoutes.js");

const errorHandler = require("./middleware/errorHandler.js");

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

app.use(errorHandler);

let dispatcherRunning = false;

app.listen(PORT, () => {
    console.log(`Server running on PORT ${PORT}`);

    setInterval(async () => {
        if (dispatcherRunning) {return;}

        dispatcherRunning = true;

        try {
            await dispatchOutboxEvents();
        } catch (error) {
            console.error("Outbox dispatch error:", error.message);
        } finally {
            dispatcherRunning = false;
        }
    }, 2000);
});