const crypto = require("crypto");
const Booking = require("../models/Booking");

const bookingPopulate = {
  path: "pgListingId",
  select: "title city address pricePerMonth images landlordId",
};

const createRazorpayOrder = async ({ amount, bookingId, userId }) => {
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;

  if (!keyId || !keySecret) {
    const error = new Error("Razorpay keys are missing in backend .env");
    error.statusCode = 500;
    throw error;
  }

  const auth = Buffer.from(`${keyId}:${keySecret}`).toString("base64");
  const response = await fetch("https://api.razorpay.com/v1/orders", {
    method: "POST",
    headers: {
      Authorization: `Basic ${auth}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      amount,
      currency: "INR",
      receipt: `booking_${bookingId}`,
      notes: {
        bookingId,
        userId,
      },
    }),
  });

  const data = await response.json();

  if (!response.ok) {
    const error = new Error(data.error?.description || "Failed to create Razorpay order");
    error.statusCode = response.status;
    throw error;
  }

  return data;
};

const createPaymentIntent = async (req, res) => {
  try {
    const { bookingId } = req.body;
    const booking = await Booking.findById(bookingId);

    if (!booking) {
      return res.status(404).json({ message: "Booking not found" });
    }

    if (booking.userId.toString() !== req.user.id) {
      return res.status(403).json({ message: "You can pay only for your own bookings" });
    }

    if (["cancelled", "rejected", "completed"].includes(booking.status)) {
      return res.status(400).json({ message: "This booking cannot be paid" });
    }

    if (booking.paymentStatus === "paid") {
      return res.status(400).json({ message: "This booking is already paid" });
    }

    const amount = booking.totalAmount * 100;
    const order = await createRazorpayOrder({
      amount,
      bookingId: booking._id.toString(),
      userId: req.user.id,
    });

    res.status(200).json({
      provider: "razorpay",
      keyId: process.env.RAZORPAY_KEY_ID,
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      bookingId: booking._id,
    });
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message || "Failed to create payment order" });
  }
};

const verifyPayment = async (req, res) => {
  try {
    const {
      bookingId,
      razorpayOrderId,
      razorpayPaymentId,
      razorpaySignature,
    } = req.body;

    const booking = await Booking.findById(bookingId);

    if (!booking) {
      return res.status(404).json({ message: "Booking not found" });
    }

    if (booking.userId.toString() !== req.user.id) {
      return res.status(403).json({ message: "You can verify only your own payments" });
    }

    if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
      return res.status(400).json({ message: "Payment verification data is missing" });
    }

    const expectedSignature = crypto
      .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
      .update(`${razorpayOrderId}|${razorpayPaymentId}`)
      .digest("hex");

    if (expectedSignature !== razorpaySignature) {
      return res.status(400).json({ message: "Payment signature verification failed" });
    }

    booking.paymentStatus = "paid";
    booking.status = "confirmed";
    booking.paymentIntentId = razorpayPaymentId;

    await booking.save();

    const populatedBooking = await Booking.findById(booking._id).populate(bookingPopulate);

    res.status(200).json({
      message: "Payment verified",
      booking: populatedBooking,
    });
  } catch (error) {
    res.status(500).json({ message: error.message || "Failed to verify payment" });
  }
};

module.exports = {
  createPaymentIntent,
  verifyPayment,
};
