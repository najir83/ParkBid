require("dotenv").config();
const mongoose = require("mongoose");
const models = require("./models");
async function connect() {
  if (!process.env.MONGODB_URI)
    throw new Error("Missing MongoDB configuration");
  await mongoose.connect(process.env.MONGODB_URI, {
    dbName: "parkbid",
    serverSelectionTimeoutMS: 10000,
  });
  await Promise.all(Object.values(models).map((model) => model.init()));
}
module.exports = { connect, mongoose };
