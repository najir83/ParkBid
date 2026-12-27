const router = require("express").Router();
const { z } = require("zod");
const { mongoose } = require("../db");
const { Booking, Transaction } = require("../models");
const { id, send, validate, roles } = require("../http");
const { hold, change } = require("../services/bookings");
const time = z.iso.datetime({ offset: true });
const tx = (fn) => mongoose.connection.transaction(fn);
router.get("/wallet/transactions", async (req, res) =>
  send(
    res,
    await Transaction.find({ userId: req.user.id }).sort({
      createdAt: -1,
      _id: -1,
    }),
  ),
);
router.get("/bookings", async (req, res) => {
  const rows = await Booking.find({ userId: req.user.id })
    .sort({ createdAt: -1 })
    .lean();
  for (const row of rows)
    if (row.status === "HELD" && row.expiresAt <= new Date())
      row.status = "EXPIRED";
  send(res, rows);
});
router.post(
  "/bookings",
  validate({
    slotId: id,
    carId: id,
    start: time,
    end: time,
    pricePaise: z.number().int().positive(),
  }),
  async (req, res) => {
    try {
      send(res, await tx((s) => hold(s, req.user.id, req.input)), 201);
    } catch (e) {
      if (e.code === 11000)
        return res
          .status(409)
          .json({ error: "Car or space already booked for this time" });
      throw e;
    }
  },
);
for (const action of ["confirm", "cancel"])
  router.post("/bookings/:id/" + action, async (req, res) => {
    const key = id.parse(req.params.id);
    send(res, await tx((s) => change(s, req.user, key, action)));
  });
for (const action of ["entry", "exit"])
  router.post(
    "/gate/" + action,
    roles("ADMIN", "OWNER"),
    validate({ ticket: z.uuid() }),
    async (req, res) =>
      send(res, await tx((s) => change(s, req.user, req.input.ticket, action))),
  );
module.exports = router;
