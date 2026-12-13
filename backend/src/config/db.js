const mongoose = require("mongoose");
const env = require("./env");

async function connectDB() {
  mongoose.set("strictQuery", true);
  await mongoose.connect(env.MONGO_URI, { maxPoolSize: 50, serverSelectionTimeoutMS: 10000 });
  // Make sure unique / compound indexes exist (SRS 7.9)
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
  console.log("[db] connected, indexes ready");
}

module.exports = connectDB;
