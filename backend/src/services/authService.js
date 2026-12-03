const bcrypt = require("bcrypt");
const { createUser, findUserByEmail } = require("./userService.js");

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

module.exports = { registerUser };