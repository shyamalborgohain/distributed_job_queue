const bcrypt = require("bcrypt");
const { createUser, findUserByEmail } = require("./userService.js");
const jwt = require("jsonwebtoken");

const registerUser = async (email, password) => {
    const existingUser = await findUserByEmail(email);

    if (existingUser) {
        const error = new Error("User already exists");
        error.statusCode = 409;
        throw error;
    }

    const passwordHash = await bcrypt.hash(password, 12);
    try {
        const user = await createUser(email, passwordHash);
        return user;
    } catch (error) {
        if (error.code == "23505") {
            const duplicateError = new Error("Email already registered");
            duplicateError.statusCode = 409;
            throw duplicateError;
        }
        throw error;
    }
};

const loginUser = async (email, password) => {
    const user = await findUserByEmail(email);

    if (!user) {
        const error = new Error("Invalid email or password");
        error.statusCode = 401;
        throw error;
    }

    const isMatch = await bcrypt.compare(password, user.password_hash);

    if (!isMatch) {
        const error = new Error("Invalid email or password");
        error.statusCode = 401;
        throw error;
    }
    
    const token = jwt.sign(
        {
            userId: user.id,
            role: user.role
        },
        process.env.JWT_SECRET,
        {expiresIn: process.env.JWT_EXPIRES_IN || "1h"}
    );

    return {
        user: {
            id: user.id,
            email: user.email,
            role: user.role
        },
        token
    };
};


module.exports = {
    registerUser,
    loginUser
};