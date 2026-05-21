const express = require("express");
const {
  getAllListings,
  getMyListings,
  getById,
  createListing,
  updateListing,
  deleteListing,
} = require("../controllers/pgListingController");
const verifyToken = require("../middleware/auth");

const router = express.Router();

router.get("/", getAllListings);
router.get("/mine", verifyToken, getMyListings);
router.get("/:id", getById);
router.post("/", verifyToken, createListing);
router.put("/:id", verifyToken, updateListing);
router.delete("/:id", verifyToken, deleteListing);

module.exports = router;
