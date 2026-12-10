const validateRegistration = async (req, res, next) => {
    const { email, password } = req.body;

    if (!email || !password) {
        return res.status(400).json({
            error: "Email and password are required"
        });
    }

    if (typeof email !== "string" || typeof password !== "string") {
        return res.status(400).json({
            error: "Email and password must be strings"
        });
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return res.status(400).json({
            error: "Invalid email format"
        });
    }

    if (password.length < 8) {
        return res.status(400).json({
            error: "Password must be at least 8 characters"
        });
    }

    next();
};

const validateLogin = async (req, res, next) => {
    const { email, password } = req.body;
    
    if (!email || !password) {
        return res.status(400).json({
            error: "Email and password are required"
        });
    }

    if (typeof email !== "string" || typeof password !== "string") {
        return res.status(400).json({
            error: "Email and password must be strings"
        });
    }

    next();
}

module.exports = {
    validateRegistration,
    validateLogin
};