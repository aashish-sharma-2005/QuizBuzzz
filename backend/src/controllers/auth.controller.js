const bcrypt = require('bcrypt');
const User = require('../models/User');
const env = require('../config/env');
const v = require('../utils/validators');
const { signToken } = require('../middleware/auth');
const { asyncHandler, HttpError } = require('../middleware/error');

const publicUser = (u) => ({ id: u._id, name: u.name, email: u.email, role: u.role, profileImage: u.profileImage });

exports.register = asyncHandler(async (req, res) => {
  const body = v.register.parse(req.body);
  if (body.role === 'teacher' && env.TEACHER_SIGNUP_CODE && body.teacherCode !== env.TEACHER_SIGNUP_CODE) {
    throw new HttpError(403, 'Teacher sign-up code is incorrect');
  }
  if (await User.exists({ email: body.email })) throw new HttpError(409, 'An account with this email already exists');
  const password = await bcrypt.hash(body.password, env.BCRYPT_ROUNDS);
  const user = await User.create({ name: body.name, email: body.email, password, role: body.role });
  res.status(201).json({ token: signToken(user), user: publicUser(user) });
});

exports.login = asyncHandler(async (req, res) => {
  const body = v.login.parse(req.body);
  const user = await User.findOne({ email: body.email }).select('+password');
  const ok = user && (await bcrypt.compare(body.password, user.password));
  if (!ok) throw new HttpError(401, 'Email or password is incorrect');
  res.json({ token: signToken(user), user: publicUser(user) });
});

exports.me = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user.id);
  if (!user) throw new HttpError(401, 'Account no longer exists');
  res.json({ user: publicUser(user) });
});

// JWTs are stateless: the client discards the token. Endpoint exists so logout is an explicit, loggable action.
exports.logout = (req, res) => res.json({ message: 'Logged out' });

exports.config = (req, res) => res.json({ teacherCodeRequired: !!env.TEACHER_SIGNUP_CODE });
