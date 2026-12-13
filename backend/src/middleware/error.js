const { ZodError } = require("zod");

const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const notFound = (req, res) => res.status(404).json({ message: "Not found" });

// eslint-disable-next-line no-unused-vars
const errorHandler = (err, req, res, next) => {
  if (err instanceof ZodError) {
    const first = err.issues[0];
    const field = first.path.length ? first.path.join(".") + ": " : "";
    return res.status(400).json({ message: field + first.message });
  }
  if (err.code === 11000) return res.status(409).json({ message: "That value is already in use" });
  if (err.name === "CastError") return res.status(400).json({ message: "Invalid id" });
  const status = err.status || 500;
  if (status >= 500) console.error("[error]", err);
  res.status(status).json({ message: status >= 500 ? "Something went wrong on our side" : err.message });
};

module.exports = { asyncHandler, HttpError, notFound, errorHandler };
