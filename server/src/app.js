const { mongoose } = require("./db");
const express = require("express");
const { send, errors } = require("./http");
const app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "32kb" }));
app.get("/health", async (req, res) => {
  if (mongoose.connection.readyState !== 1)
    return res.status(503).json({ error: "Database unavailable" });
  await mongoose.connection.db.command({ ping: 1 });
  send(res, {
    mongodb: "connected",
    database: mongoose.connection.host?.endsWith(".mongodb.net")
      ? "atlas"
      : "other",
    redis: await require("./services/cache").status(),
  });
});
app.use(
  "/api",
  require("./routes/accounts"),
  require("./routes/parking"),
  require("./routes/bookings"),
);
app.use(
  express.static(require("path").resolve(__dirname, "../../client/dist")),
);
app.use((req, res) => res.status(404).json({ error: "Route not found" }));
app.use(errors);

module.exports = app;
