const express = require("express");
const {
  createPaymentIntent,
  verifyPayment,
} = require("../controllers/paymentController");
const verifyToken = require("../middleware/auth");

const router = express.Router();

router.post("/create-intent", verifyToken, createPaymentIntent);
router.post("/verify", verifyToken, verifyPayment);

module.exports = router;
