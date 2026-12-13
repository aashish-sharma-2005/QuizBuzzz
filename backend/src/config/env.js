require("dotenv").config();

const isProd = process.env.NODE_ENV === "production";

if (isProd && (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 24)) {
  throw new Error("JWT_SECRET must be set (24+ chars) in production");
}

module.exports = {
  isProd,
  PORT: Number(process.env.PORT) || 5000,
  MONGO_URI: process.env.MONGO_URI || "mongodb://127.0.0.1:27017/quizbuzz",
  JWT_SECRET: process.env.JWT_SECRET || "dev-only-secret-change-me",
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || "7d",
  CLIENT_URLS: (process.env.CLIENT_URL || "http://localhost:5173").split(",").map((s) => s.trim()).filter(Boolean),
  TEACHER_SIGNUP_CODE: process.env.TEACHER_SIGNUP_CODE || "",
  SERVE_CLIENT: process.env.SERVE_CLIENT === "true",
  QUESTION_DURATION_MS: Number(process.env.QUESTION_DURATION_MS) || 30000,
  BREAK_MS: Number(process.env.BREAK_MS) || 8000,
  START_COUNTDOWN_MS: Number(process.env.START_COUNTDOWN_MS) || 4000,
  BCRYPT_ROUNDS: Number(process.env.BCRYPT_ROUNDS) || 10,
  AUTH_RATE_MAX: Number(process.env.AUTH_RATE_MAX) || 2000, // per 15 min per IP (schools share one IP)
};
