const { Schema, model } = require("mongoose");
const id = Schema.Types.ObjectId;
const booking = new Schema(
  {
    userId: id,
    carId: id,
    ownerId: id,
    slotId: id,
    lotId: id,
    registration: String,
    lot: String,
    code: String,
    start: Date,
    end: Date,
    expiresAt: Date,
    pricePaise: Number,
    status: String,
    ticket: String,
    enteredAt: Date,
    exitedAt: Date,
  },
  { timestamps: true },
);
booking.index({ userId: 1, createdAt: -1 });
booking.index({ ticket: 1 }, { unique: true, sparse: true });
const allocation = new Schema({
  bookingId: id,
  slotId: id,
  carId: id,
  timeBucket: Date,
  expiresAt: Date,
});
for (const key of ["slotId", "carId"])
  allocation.index({ [key]: 1, timeBucket: 1 }, { unique: true });
allocation.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
const ledger = new Schema(
  {
    userId: id,
    bookingId: id,
    type: String,
    amountPaise: Number,
    balancePaise: Number,
  },
  { timestamps: true },
);
ledger.index({ userId: 1, createdAt: -1 });
ledger.index(
  { bookingId: 1, type: 1 },
  { unique: true, partialFilterExpression: { bookingId: { $exists: true } } },
);
module.exports = {
  Booking: model("Booking", booking),
  Allocation: model("Allocation", allocation, "slotAllocations"),
  Transaction: model("Transaction", ledger),
};
