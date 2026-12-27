require("dotenv").config();
const mongoose = require("mongoose");

async function checkDatabase() {
  if (!process.env.MONGODB_URI) throw new Error("Missing URI");
  await mongoose.connect(process.env.MONGODB_URI, {
    dbName: "parkbid",
    serverSelectionTimeoutMS: 10000,
    autoIndex: false,
    autoCreate: false,
  });
  await mongoose.connection.db.command({ ping: 1 });
  console.log("MongoDB ping succeeded for parkbid");
}
checkDatabase()
  .catch((err) => {
    // Driver messages may contain connection details.
    console.error("MongoDB check failed:", err.name, err.code || "");
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
