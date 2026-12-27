const { randomUUID } = require("node:crypto");
const { Car, Lot, Floor, Slot, Booking, Allocation } = require("../models");
const { check, stay, price } = require("./core");
const transfer = require("./wallet");
const halfHour = 1800000;
async function hold(session, userId, input) {
  const { slotId, carId, start, end } = input;
  const { from, to, minutes } = stay(start, end);
  const car = await Car.findOne({ _id: carId, userId }).session(session);
  check(car, 404, "Car unavailable");
  const slot = await Slot.findOne({ _id: slotId, status: "ACTIVE" }).session(
    session,
  );
  check(slot, 409, "Slot unavailable");
  const floor = await Floor.findOne({ "zones._id": slot.zoneId }).session(
    session,
  );
  const zone = floor?.zones.id(slot.zoneId);
  check(zone?.type === "REGULAR", 409, "Choose a regular zone");
  const lot = await Lot.findOne({ _id: floor.lotId, active: true }).session(
    session,
  );
  check(lot, 409, "Lot unavailable");
  const pricePaise = price(zone, minutes);
  check(
    input.pricePaise === pricePaise,
    409,
    "Rate changed. Check availability again.",
  );
  const expiresAt = new Date(Math.min(Date.now() + 300000, +from));
  const booking = new Booking({
    slotId,
    carId,
    userId,
    start,
    end,
    expiresAt,
    pricePaise,
    status: "HELD",
    ownerId: lot.ownerId,
    lotId: lot.id,
    lot: lot.name,
    code: slot.code,
    registration: car.registration,
  });
  // TTL cleanup can lag. Reclaim overlapping expired buckets immediately.
  await Allocation.deleteMany(
    {
      $or: [{ slotId }, { carId }],
      timeBucket: { $gte: from, $lt: to },
      expiresAt: { $lte: new Date() },
    },
    { session },
  );
  const rows = [];
  for (let t = +from; t < +to; t += halfHour)
    rows.push({
      slotId,
      carId,
      bookingId: booking.id,
      timeBucket: new Date(t),
      expiresAt,
    });
  await Allocation.insertMany(rows, { session });
  return booking.save({ session });
}
async function change(session, user, key, action) {
  const gate = ["entry", "exit"].includes(action);
  const b = await Booking.findOne(
    gate ? { ticket: key } : { _id: key, userId: user.id },
  ).session(session);
  check(b, 404, "Booking not found");
  const now = new Date();
  const filter = { bookingId: b.id };
  if (gate) {
    check(
      user.role === "ADMIN" ||
        (user.role === "OWNER" && String(b.ownerId) === user.id),
      403,
      "Only this lot's operator can scan tickets",
    );
    const entering = action === "entry";
    check(
      entering
        ? b.status === "CONFIRMED" && now >= b.start && now < b.end
        : b.status === "INSIDE",
      409,
      "Ticket outside its valid state or time",
    );
    const result = await Slot.updateOne(
      entering
        ? { _id: b.slotId, status: "ACTIVE", occupancy: "VACANT" }
        : { _id: b.slotId, occupancy: "OCCUPIED" },
      { $set: { occupancy: entering ? "OCCUPIED" : "VACANT" } },
      { session },
    );
    check(result.modifiedCount, 409, "Check physical slot occupancy");
    b.status = entering ? "INSIDE" : "COMPLETED";
    if (entering) b.enteredAt = now;
    else {
      b.exitedAt = now;
      await Allocation.deleteMany(filter, { session });
    }
  } else if (action === "confirm") {
    // A booking ID is the payment idempotency key.
    if (b.ticket) return b;
    check(
      b.status === "HELD" && b.expiresAt > now,
      409,
      "Hold expired or cancelled",
    );
    check(
      await Lot.exists({ _id: b.lotId, active: true }).session(session),
      409,
      "Lot closed",
    );
    check(
      await Slot.exists({ _id: b.slotId, status: "ACTIVE" }).session(session),
      409,
      "Slot unavailable",
    );
    const result = await Allocation.updateMany(
      { ...filter, expiresAt: { $gt: now } },
      { $unset: { expiresAt: 1 } },
      { session },
    );
    check(
      result.modifiedCount === (b.end - b.start) / halfHour,
      409,
      "Hold unavailable",
    );
    await transfer(session, user.id, -b.pricePaise, "PAYMENT", b.id);
    b.ticket = randomUUID();
    b.status = "CONFIRMED";
  } else {
    if (b.status === "CANCELLED") return b;
    check(
      (b.status === "CONFIRMED" && now < b.start) ||
        (b.status === "HELD" && now < b.expiresAt),
      409,
      "Cancellation window closed",
    );
    if (b.status === "CONFIRMED")
      await transfer(session, user.id, b.pricePaise, "REFUND", b.id);
    await Allocation.deleteMany(filter, { session });
    b.status = "CANCELLED";
  }
  return b.save({ session });
}
module.exports = { hold, change };
