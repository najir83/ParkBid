const { connect, mongoose } = require("./db");
const app = require("./app");
async function start() {
  if ((process.env.JWT_SECRET || "").length < 32) {
    console.error("Set JWT_SECRET to a random value of at least 32 characters");
    process.exitCode = 1;
    return;
  }
  await connect();
  require("./services/cache").start();
  const port = Number(process.env.PORT || 4000);
  app.listen(port, "127.0.0.1", () =>
    console.log("ParkBid http://127.0.0.1:" + port),
  );
}
start().catch(async (err) => {
  console.error(
    "Startup failed. Check MongoDB URI, Atlas network access and indexes.",
    err.name,
  );
  await mongoose.disconnect();
  process.exitCode = 1;
});
