const express = require("express");

const { register, login } = require("../controllers/authController.js");

const { validateRegistration, validateLogin } = require("../validators/authValidator.js");

const router = express.Router();

router.post("/register", validateRegistration, register);
router.post("/login", validateLogin, login);

module.exports = router;