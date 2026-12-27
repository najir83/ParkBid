const mongoose = require("mongoose");
const id = { type: mongoose.Schema.Types.ObjectId, required: true };
const required = { type: String, required: true };
function model(name, fields, indexes = []) {
  const schema = new mongoose.Schema(fields, {
    timestamps: true,
    versionKey: false,
  });
  for (const keys of indexes) schema.index(keys, { unique: true });
  return mongoose.model(name, schema);
}

const User = model(
  "User",
  {
    name: required,
    email: required,
    hash: { ...required, select: false },
    role: {
      type: String,
      enum: ["CUSTOMER", "OWNER", "ADMIN"],
      default: "CUSTOMER",
    },
    // Embedded so signup creates the wallet in the same write.
    availableBalance: { type: Number, default: 0, min: 0 },
    reservedBalance: { type: Number, default: 0, min: 0 },
  },
  [{ email: 1 }],
);
const Car = model(
  "Car",
  { userId: id, registration: required, model: required },
  [{ registration: 1 }],
);
const Lot = model("Lot", {
  ownerId: id,
  name: required,
  address: required,
  active: { type: Boolean, default: true },
});
const zone = new mongoose.Schema({
  name: required,
  type: { type: String, enum: ["REGULAR", "PREMIUM"], required: true },
  pricing: { type: String, enum: ["HOURLY", "FLAT"] },
  ratePaise: { type: Number, min: 1 },
});
// A floor and its mandatory premium zone are always written together.
const Floor = model(
  "Floor",
  {
    lotId: id,
    number: { type: Number, required: true },
    zones: {
      type: [zone],
      validate: (zones) =>
        zones.filter((z) => z.type === "PREMIUM").length === 1,
    },
  },
  [{ lotId: 1, number: 1 }],
);
const Slot = model(
  "Slot",
  {
    zoneId: id,
    code: required,
    status: {
      type: String,
      enum: ["ACTIVE", "MAINTENANCE", "DISABLED"],
      default: "ACTIVE",
    },
    occupancy: {
      type: String,
      enum: ["VACANT", "OCCUPIED"],
      default: "VACANT",
    },
  },
  [{ zoneId: 1, code: 1 }],
);
module.exports = { User, Car, Lot, Floor, Slot, ...require("./booking") };
