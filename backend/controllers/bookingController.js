const Booking = require("../models/Booking");
const PGListing = require("../models/PGListing");
const User = require("../models/User");

const bookingPopulate = [
  { path: "pgListingId", select: "title city address pricePerMonth images landlordId" },
  { path: "userId", select: "name email phone" },
];

const isReleasedStatus = (status) => ["cancelled", "rejected"].includes(status);

const releaseRoomIfNeeded = async (booking) => {
  if (!booking || isReleasedStatus(booking.status)) {
    return;
  }

  const listingId = booking.pgListingId._id || booking.pgListingId;
  await PGListing.findByIdAndUpdate(listingId, { $inc: { availableRooms: 1 } });
};

const createBooking = async (req, res) => {
  try {
    const userId = req.user.id;
    const { pgListingId, checkInDate } = req.body;
    const user = await User.findById(userId);

    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    if (user.userType !== "tenant") {
      return res.status(403).json({ message: "Only tenants can create bookings" });
    }

    const listing = await PGListing.findById(pgListingId);

    if (!listing) {
      return res.status(404).json({ message: "PG listing not found" });
    }

    const requestedCheckIn = new Date(checkInDate);
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    if (Number.isNaN(requestedCheckIn.getTime()) || requestedCheckIn < today) {
      return res.status(400).json({ message: "Check-in date cannot be in the past" });
    }

    const reservedListing = await PGListing.findOneAndUpdate(
      { _id: listing._id, availableRooms: { $gt: 0 } },
      { $inc: { availableRooms: -1 } },
      { new: true }
    );

    if (!reservedListing) {
      return res.status(400).json({ message: "No rooms are available for this PG" });
    }

    const booking = await Booking.create({
      userId,
      pgListingId,
      checkInDate: requestedCheckIn,
      totalAmount: reservedListing.pricePerMonth,
      status: "pending",
      paymentStatus: "pending",
    });

    const populatedBooking = await Booking.findById(booking._id).populate(bookingPopulate);

    res.status(201).json({ booking: populatedBooking });
  } catch (error) {
    res.status(500).json({ message: error.message || "Failed to create booking" });
  }
};

const getMyBookings = async (req, res) => {
  try {
    const userId = req.user.id;
    const bookings = await Booking.find({ userId })
      .populate(bookingPopulate)
      .sort({ createdAt: -1 });

    res.status(200).json({ bookings });
  } catch (error) {
    res.status(500).json({ message: error.message || "Failed to fetch bookings" });
  }
};

const getLandlordBookings = async (req, res) => {
  try {
    const user = await User.findById(req.user.id);

    if (!user || user.userType !== "landlord") {
      return res.status(403).json({ message: "Only landlords can view listing bookings" });
    }

    const listings = await PGListing.find({ landlordId: req.user.id }).select("_id");
    const listingIds = listings.map((listing) => listing._id);
    const bookings = await Booking.find({ pgListingId: { $in: listingIds } })
      .populate(bookingPopulate)
      .sort({ createdAt: -1 });

    res.status(200).json({ bookings });
  } catch (error) {
    res.status(500).json({ message: error.message || "Failed to fetch listing bookings" });
  }
};

const updateBookingStatus = async (req, res) => {
  try {
    const { status } = req.body;
    const allowedStatuses = ["pending", "confirmed", "active", "completed", "rejected"];

    if (!allowedStatuses.includes(status)) {
      return res.status(400).json({ message: "Invalid booking status" });
    }

    const booking = await Booking.findById(req.params.id).populate("pgListingId");

    if (!booking) {
      return res.status(404).json({ message: "Booking not found" });
    }

    if (booking.pgListingId.landlordId.toString() !== req.user.id) {
      return res.status(403).json({ message: "You can update only bookings for your listings" });
    }

    if (booking.status === "cancelled") {
      return res.status(400).json({ message: "Cancelled bookings cannot be updated" });
    }

    if (isReleasedStatus(booking.status) && status !== booking.status) {
      return res.status(400).json({ message: "Released bookings cannot be reactivated" });
    }

    if (status === "rejected" && !isReleasedStatus(booking.status)) {
      await releaseRoomIfNeeded(booking);
    }

    booking.status = status;
    await booking.save();

    const populatedBooking = await Booking.findById(booking._id).populate(bookingPopulate);

    res.status(200).json({ booking: populatedBooking });
  } catch (error) {
    res.status(500).json({ message: error.message || "Failed to update booking" });
  }
};

const cancelMyBooking = async (req, res) => {
  try {
    const booking = await Booking.findById(req.params.id);

    if (!booking) {
      return res.status(404).json({ message: "Booking not found" });
    }

    if (booking.userId.toString() !== req.user.id) {
      return res.status(403).json({ message: "You can cancel only your own bookings" });
    }

    if (["completed", "cancelled", "rejected"].includes(booking.status)) {
      return res.status(400).json({ message: "This booking cannot be cancelled" });
    }

    await releaseRoomIfNeeded(booking);
    booking.status = "cancelled";
    await booking.save();

    const populatedBooking = await Booking.findById(booking._id).populate(bookingPopulate);

    res.status(200).json({ booking: populatedBooking });
  } catch (error) {
    res.status(500).json({ message: error.message || "Failed to cancel booking" });
  }
};

module.exports = {
  createBooking,
  getMyBookings,
  getLandlordBookings,
  updateBookingStatus,
  cancelMyBooking,
};
