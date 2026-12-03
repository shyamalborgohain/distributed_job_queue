const { registerUser } = require("../services/authService.js");

const register = async (req, res, next) => {
    try {
        const { email, password } = req.body;

        const user = await registerUser(email, password);

        res.status(201).json({
            message: "User registered successfully", user
        });
    } catch (error) {
        next(error);
    }
};

module.exports = { register };