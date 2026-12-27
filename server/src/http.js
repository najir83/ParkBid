const { z } = require("zod");
const jwt = require("jsonwebtoken");
const { User } = require("./models");
const { check } = require("./services/core");
const id = z.string().regex(/^[a-f\d]{24}$/i);
const name = z.string().trim().min(1).max(100);
const validate = (fields) => (req, res, next) => {
  req.input = z.strictObject(fields).parse(req.body);
  next();
};
const send = (res, data, status = 200) => res.status(status).json({ data });
async function auth(req, res, next) {
  let token;
  try {
    token = jwt.verify(
      (req.headers.authorization || "").replace(/^Bearer /i, ""),
      process.env.JWT_SECRET,
      { algorithms: ["HS256"] },
    );
  } catch {
    return res.status(401).json({ error: "Missing or invalid token" });
  }
  req.user = await User.findById(token.sub);
  check(req.user, 401, "Account unavailable");
  next();
}
const roles =
  (...allowed) =>
  (req, res, next) => {
    check(allowed.includes(req.user.role), 403, "Insufficient permissions");
    next();
  };
function errors(err, req, res, next) {
  if (err instanceof z.ZodError)
    return res.status(400).json({ error: "Invalid input", issues: err.issues });
  if (err.code === 11000)
    return res.status(409).json({ error: "Already exists" });
  if (
    err.name === "CastError" ||
    err.name === "ValidationError" ||
    err.type === "entity.parse.failed"
  )
    return res.status(400).json({ error: "Invalid data" });
  if (err.status >= 400 && err.status < 500)
    return res.status(err.status).json({ error: err.message });
  console.error("Request failed", err.name);
  res.status(500).json({ error: "Internal server error" });
}
module.exports = { id, name, validate, send, auth, roles, errors };
