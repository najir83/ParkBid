const router = require("express").Router();
const { z } = require("zod");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { User, Car } = require("../models");
const { check } = require("../services/core");
const { id, name, validate, auth, send, roles } = require("../http");

const credentials = {
  email: z.string().trim().email().toLowerCase(),
  password: z
    .string()
    .min(8)
    .refine((v) => Buffer.byteLength(v) <= 72, "Maximum 72 bytes"),
};
const profile = (u) => ({
  id: u.id,
  name: u.name,
  email: u.email,
  role: u.role,
});
router.post(
  "/auth/register",
  validate({ name, ...credentials }),
  async (req, res) => {
    const { name, email, password } = req.input;
    const user = await User.create({
      name,
      email,
      hash: await bcrypt.hash(password, 12),
    });
    send(res, profile(user), 201);
  },
);
router.post("/auth/login", validate(credentials), async (req, res) => {
  const user = await User.findOne({ email: req.input.email }).select("+hash");
  check(
    user && (await bcrypt.compare(req.input.password, user.hash)),
    401,
    "Invalid credentials",
  );
  const token = jwt.sign({ sub: user.id }, process.env.JWT_SECRET, {
    expiresIn: "8h",
  });
  send(res, { token, user: profile(user) });
});
router.use(auth);
router.get("/me", (req, res) => send(res, profile(req.user)));
router.patch("/me", validate({ name }), async (req, res) => {
  req.user.name = req.input.name;
  send(res, profile(await req.user.save()));
});

const car = {
  registration: z
    .string()
    .trim()
    .toUpperCase()
    .transform((v) => v.replace(/[ -]/g, ""))
    .pipe(z.string().regex(/^[A-Z0-9]{4,15}$/)),
  model: name,
};
router.get("/cars", async (req, res) =>
  send(res, await Car.find({ userId: req.user.id })),
);
router.post("/cars", validate(car), async (req, res) => {
  send(res, await Car.create({ ...req.input, userId: req.user.id }), 201);
});
router.put("/cars/:id", validate(car), async (req, res) => {
  const updated = await Car.findOneAndUpdate(
    { _id: id.parse(req.params.id), userId: req.user.id },
    req.input,
    { returnDocument: "after" },
  );
  check(updated, 404, "Car unavailable");
  send(res, updated);
});
router.delete("/cars/:id", async (req, res) => {
  const deleted = await Car.findOneAndDelete({
    _id: id.parse(req.params.id),
    userId: req.user.id,
  });
  check(deleted, 404, "Car unavailable");
  send(res, { deleted: true });
});

const balance = (u) => ({
  currency: "INR",
  unit: "paise",
  availableBalance: u.availableBalance,
  reservedBalance: u.reservedBalance,
});
router.get("/wallet", (req, res) => send(res, balance(req.user)));
// Development credits only. No public self-funding or payment processing.
router.post(
  "/wallet/credit",
  roles("ADMIN"),
  validate({
    userId: id,
    amountPaise: z.number().int().positive().max(1000000),
  }),
  async (req, res) => {
    check(
      process.env.DEMO_CREDITS === "true" &&
        process.env.NODE_ENV !== "production",
      403,
      "Demo credits disabled",
    );
    const { userId, amountPaise } = req.input;
    const transfer = require("../services/wallet");
    const user = await User.db.transaction((s) =>
      transfer(s, userId, amountPaise, "CREDIT"),
    );
    send(res, balance(user));
  },
);
module.exports = router;
