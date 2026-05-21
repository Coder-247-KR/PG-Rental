const express = require("express");
const {
  createBooking,
  getMyBookings,
  getLandlordBookings,
  updateBookingStatus,
  cancelMyBooking,
} = require("../controllers/bookingController");
const verifyToken = require("../middleware/auth");

const router = express.Router();

router.post("/", verifyToken, createBooking);
router.get("/my", verifyToken, getMyBookings);
router.get("/landlord", verifyToken, getLandlordBookings);
router.patch("/:id/status", verifyToken, updateBookingStatus);
router.patch("/:id/cancel", verifyToken, cancelMyBooking);

module.exports = router;
