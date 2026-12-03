const express = require("express");

const { register } = require("../controllers/authController.js");

const { validateRegistration } = require("../validators/authValidator.js");

const router = express.Router();

router.post("/register", validateRegistration, register);

module.exports = router;