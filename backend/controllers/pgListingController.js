const PGListing = require("../models/PGListing");
const User = require("../models/User");

const listingFields = [
  "title",
  "description",
  "city",
  "address",
  "totalRooms",
  "availableRooms",
  "pricePerMonth",
  "amenities",
  "images",
];

const assertLandlord = async (userId) => {
  const user = await User.findById(userId);

  if (!user) {
    const error = new Error("User not found");
    error.statusCode = 404;
    throw error;
  }

  if (user.userType !== "landlord") {
    const error = new Error("Only landlords can manage PG listings");
    error.statusCode = 403;
    throw error;
  }

  return user;
};

const normalizeListingPayload = (body) => {
  const payload = {};

  listingFields.forEach((field) => {
    if (body[field] !== undefined) {
      payload[field] = body[field];
    }
  });

  if (payload.totalRooms !== undefined) {
    payload.totalRooms = Number(payload.totalRooms);
  }

  if (payload.availableRooms !== undefined) {
    payload.availableRooms = Number(payload.availableRooms);
  }

  if (payload.pricePerMonth !== undefined) {
    payload.pricePerMonth = Number(payload.pricePerMonth);
  }

  if (payload.amenities !== undefined && !Array.isArray(payload.amenities)) {
    payload.amenities = [];
  }

  if (payload.images !== undefined && !Array.isArray(payload.images)) {
    payload.images = [];
  }

  return payload;
};

const validateListingPayload = (payload, requireAllFields = true) => {
  const requiredFields = [
    "title",
    "description",
    "city",
    "address",
    "totalRooms",
    "availableRooms",
    "pricePerMonth",
  ];

  if (requireAllFields) {
    const missingField = requiredFields.find((field) => payload[field] === undefined || payload[field] === "");

    if (missingField) {
      return "All fields are required";
    }
  }

  if (payload.totalRooms !== undefined && (!Number.isFinite(payload.totalRooms) || payload.totalRooms < 1)) {
    return "Total rooms must be at least 1";
  }

  if (payload.availableRooms !== undefined && (!Number.isFinite(payload.availableRooms) || payload.availableRooms < 0)) {
    return "Available rooms cannot be negative";
  }

  if (payload.pricePerMonth !== undefined && (!Number.isFinite(payload.pricePerMonth) || payload.pricePerMonth < 1)) {
    return "Monthly rent must be at least 1";
  }

  if (
    payload.totalRooms !== undefined &&
    payload.availableRooms !== undefined &&
    payload.availableRooms > payload.totalRooms
  ) {
    return "Available rooms cannot exceed total rooms";
  }

  return "";
};

const getAllListings = async (req, res) => {
  try {
    const { city, maxRent, availableOnly, sort = "latest" } = req.query;
    const filter = {};

    if (city) {
      filter.city = new RegExp(city, "i");
    }

    if (maxRent) {
      filter.pricePerMonth = { $lte: Number(maxRent) };
    }

    if (availableOnly === "true") {
      filter.availableRooms = { $gt: 0 };
    }

    const sortMap = {
      latest: { createdAt: -1 },
      rentLow: { pricePerMonth: 1 },
      rentHigh: { pricePerMonth: -1 },
    };

    const listings = await PGListing.find(filter).sort(sortMap[sort] || sortMap.latest);

    res.status(200).json({
      listings,
      total: listings.length,
    });
  } catch (error) {
    res.status(500).json({ message: error.message || "Failed to fetch listings" });
  }
};

const getMyListings = async (req, res) => {
  try {
    await assertLandlord(req.user.id);

    const listings = await PGListing.find({ landlordId: req.user.id }).sort({ createdAt: -1 });

    res.status(200).json({ listings });
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message || "Failed to fetch your listings" });
  }
};

const getById = async (req, res) => {
  try {
    const { id } = req.params;
    const listing = await PGListing.findById(id);

    if (!listing) {
      return res.status(404).json({ message: "Listing not found" });
    }

    res.status(200).json({ listing });
  } catch (error) {
    res.status(500).json({ message: error.message || "Failed to fetch listing" });
  }
};

const createListing = async (req, res) => {
  try {
    await assertLandlord(req.user.id);

    const payload = normalizeListingPayload(req.body);
    const validationError = validateListingPayload(payload);

    if (validationError) {
      return res.status(400).json({ message: validationError });
    }

    const listing = await PGListing.create({
      ...payload,
      landlordId: req.user.id,
      amenities: payload.amenities || [],
      images: payload.images || [],
    });

    res.status(201).json({ listing });
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message || "Failed to create listing" });
  }
};

const updateListing = async (req, res) => {
  try {
    await assertLandlord(req.user.id);

    const listing = await PGListing.findById(req.params.id);

    if (!listing) {
      return res.status(404).json({ message: "Listing not found" });
    }

    if (listing.landlordId.toString() !== req.user.id) {
      return res.status(403).json({ message: "You can update only your own listings" });
    }

    const payload = normalizeListingPayload(req.body);
    const validationError = validateListingPayload({
      totalRooms: payload.totalRooms ?? listing.totalRooms,
      availableRooms: payload.availableRooms ?? listing.availableRooms,
      pricePerMonth: payload.pricePerMonth ?? listing.pricePerMonth,
    }, false);

    if (validationError) {
      return res.status(400).json({ message: validationError });
    }

    Object.assign(listing, payload);
    await listing.save();

    res.status(200).json({ listing });
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message || "Failed to update listing" });
  }
};

const deleteListing = async (req, res) => {
  try {
    await assertLandlord(req.user.id);

    const listing = await PGListing.findById(req.params.id);

    if (!listing) {
      return res.status(404).json({ message: "Listing not found" });
    }

    if (listing.landlordId.toString() !== req.user.id) {
      return res.status(403).json({ message: "You can delete only your own listings" });
    }

    await listing.deleteOne();

    res.status(200).json({ message: "Listing deleted successfully" });
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message || "Failed to delete listing" });
  }
};

module.exports = {
  getAllListings,
  getMyListings,
  getById,
  createListing,
  updateListing,
  deleteListing,
};
