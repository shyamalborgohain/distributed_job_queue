const validateJob = (jobData) => {
    if (!jobData) {
        return "Job data is required";
    }

    if (jobData.type !== "email") {
        return "Job type must be email";
    }

    if (!jobData.payload) {
        return "Job payload is required";
    }

    if (!jobData.payload.to) {
        return "Recipient email is required";
    }

    if (typeof jobData.payload.to !== "string") {
        return "Recipient email must be a string";
    }

    return null;
};

module.exports = {
    validateJob
};