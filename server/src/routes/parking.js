const cache = require("../services/cache");
const router = require("express").Router();
const { z } = require("zod");
const { Lot, Floor, Slot } = require("../models");
const { check, stay, price, candidates } = require("../services/core");
const { id, name, validate, send, roles } = require("../http");
const manage = roles("OWNER", "ADMIN");
async function lotFor(req, key, write = false) {
  const lot = await Lot.findById(id.parse(key));
  check(lot, 404, "Lot not found");
  if (write)
    check(
      req.user.role === "ADMIN" || String(lot.ownerId) === req.user.id,
      403,
      "Not your lot",
    );
  return lot;
}
async function floorFor(req, key, write = false) {
  const floor = await Floor.findById(id.parse(key));
  check(floor, 404, "Floor not found");
  await lotFor(req, floor.lotId.toString(), write);
  return floor;
}
async function zoneFor(req, key, write = false) {
  const floor = await Floor.findOne({ "zones._id": id.parse(key) });
  check(floor, 404, "Zone not found");
  const lot = await lotFor(req, String(floor.lotId), write);
  return { lot, zone: floor.zones.id(key) };
}
const lotFields = { name, address: z.string().trim().min(1).max(300) };
router.get("/lots", async (req, res) =>
  send(res, await cache.lots(res, () => Lot.find().lean())),
);
router.post("/lots", manage, validate(lotFields), async (req, res) => {
  const created = await Lot.create({ ...req.input, ownerId: req.user.id });
  await cache.invalidate();
  send(res, created, 201);
});
router.put(
  "/lots/:id",
  manage,
  validate({ ...lotFields, active: z.boolean() }),
  async (req, res) => {
    const lot = await lotFor(req, req.params.id, true);
    await lot.set(req.input).save();
    await cache.invalidate();
    send(res, lot);
  },
);
router.get("/lots/:id/floors", async (req, res) => {
  const lot = await lotFor(req, req.params.id);
  send(res, await Floor.find({ lotId: lot.id }).sort({ number: 1 }));
});
const number = z.number().int().min(-100).max(999);
router.post(
  "/lots/:id/floors",
  manage,
  validate({ number }),
  async (req, res) => {
    const lot = await lotFor(req, req.params.id, true);
    send(
      res,
      await Floor.create({
        lotId: lot.id,
        number: req.input.number,
        zones: [{ name: "PREMIUM", type: "PREMIUM" }],
      }),
      201,
    );
  },
);
router.patch("/floors/:id", manage, validate({ number }), async (req, res) => {
  const floor = await floorFor(req, req.params.id, true);
  floor.number = req.input.number;
  send(res, await floor.save());
});
router.get("/floors/:id/zones", async (req, res) =>
  send(res, (await floorFor(req, req.params.id)).zones),
);
const rates = {
  pricing: z.enum(["HOURLY", "FLAT"]),
  ratePaise: z.number().int().positive().max(10000000),
};
router.post(
  "/floors/:id/zones",
  manage,
  validate({ name: name.toUpperCase(), ...rates }),
  async (req, res) => {
    const floor = await floorFor(req, req.params.id, true);
    const updated = await Floor.findOneAndUpdate(
      { _id: floor.id, "zones.name": { $ne: req.input.name } },
      { $push: { zones: { ...req.input, type: "REGULAR" } } },
      { returnDocument: "after" },
    );
    check(updated, 409, "Zone name already used");
    send(res, updated.zones.at(-1), 201);
  },
);
router.put("/zones/:id/rates", manage, validate(rates), async (req, res) => {
  const { zone } = await zoneFor(req, req.params.id, true);
  check(zone.type === "REGULAR", 409, "Premium is auction only");
  await Floor.updateOne(
    { "zones._id": zone.id },
    {
      $set: {
        "zones.$.pricing": req.input.pricing,
        "zones.$.ratePaise": req.input.ratePaise,
      },
    },
  );
  send(res, req.input);
});
router.get("/zones/:id/slots", async (req, res) => {
  const { zone } = await zoneFor(req, req.params.id);
  send(res, await Slot.find({ zoneId: zone.id }));
});
router.post(
  "/zones/:id/slots",
  manage,
  validate({ code: name.toUpperCase() }),
  async (req, res) => {
    const { zone } = await zoneFor(req, req.params.id, true);
    send(
      res,
      await Slot.create({ zoneId: zone.id, code: req.input.code }),
      201,
    );
  },
);
router.patch(
  "/slots/:id",
  manage,
  validate({ status: z.enum(["ACTIVE", "MAINTENANCE", "DISABLED"]) }),
  async (req, res) => {
    const slot = await Slot.findById(id.parse(req.params.id));
    check(slot, 404, "Slot not found");
    await zoneFor(req, String(slot.zoneId), true);
    slot.status = req.input.status;
    send(res, await slot.save());
  },
);

router.get("/availability", async (req, res) => {
  const time = z.iso.datetime({ offset: true });
  const { zoneId, start, end } = z
    .strictObject({ zoneId: id, start: time, end: time })
    .parse(req.query);
  const { lot, zone } = await zoneFor(req, zoneId);
  check(
    lot.active && zone.type === "REGULAR",
    409,
    "Unavailable for fixed booking",
  );
  const { from, to, minutes } = stay(start, end);
  const slots = await Slot.find({ zoneId }).lean();
  const taken = await Slot.db.collection("slotAllocations").distinct("slotId", {
    $or: [
      { expiresAt: { $exists: false } },
      { expiresAt: { $gt: new Date() } },
    ],
    slotId: { $in: slots.map((s) => s._id) },
    timeBucket: { $gte: from, $lt: to },
  });
  const available = candidates(slots, new Set(taken.map(String)));
  send(res, {
    available,
    suggestedSlot: available[0] || null,
    minutes,
    pricePaise: price(zone, minutes),
    reserved: false,
  });
});
module.exports = router;
