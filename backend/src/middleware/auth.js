const jwt = require("jsonwebtoken");
const env = require("../config/env");

function protect(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return res.status(401).json({ message: "Please log in to continue" });
  try {
    const p = jwt.verify(token, env.JWT_SECRET);
    req.user = { id: String(p.id), role: p.role, name: p.name };
    next();
  } catch {
    res.status(401).json({ message: "Your session has expired. Please log in again" });
  }
}

const signToken = (user) =>
  jwt.sign({ id: user._id, role: user.role, name: user.name }, env.JWT_SECRET, { expiresIn: env.JWT_EXPIRES_IN });

module.exports = { protect, signToken };
