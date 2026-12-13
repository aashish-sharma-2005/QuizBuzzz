const mongoose = require("mongoose");
const dns = require("node:dns");

dns.setServers(["8.8.8.8", "8.8.4.4"]);

const env = require("./env");

async function connectDB() {
  mongoose.set("strictQuery", true);

  await mongoose.connect(env.MONGO_URI, {
    maxPoolSize: 50,
    serverSelectionTimeoutMS: 10000
  });

  await Promise.all(
    Object.values(mongoose.models).map((m) => m.init())
  );

  console.log("[db] connected, indexes ready");
}

module.exports = connectDB;