const bcrypt = require('bcrypt');
const { bcryptCost } = require('../config/password');
const jwt = require('jsonwebtoken');
const User = require('../models/User');

const { randomBytes, createHash } = require('node:crypto');
const cookieName = 'catalogue_refresh';
const lifetime = 7 * 24 * 60 * 60 * 1000;
const options = { httpOnly: true, secure: true, sameSite: 'strict', path: '/api/v1/auth' };
const digest = value => createHash('sha256').update(value).digest('hex');

function readCookie(req) {
  const match = /(?:^|;\s*)catalogue_refresh=([0-9a-f]{64})(?:;|$)/.exec(req.headers.cookie || '');
  return match && digest(match[1]);
}

// Une session renouvelable par compte. La rotation invalide le cookie précédent.
async function issueSession(filter, res) {
  const secret = randomBytes(32).toString('hex');
  const user = await User.findOneAndUpdate(filter, {
    $set: { refreshHash: digest(secret), refreshUntil: new Date(Date.now() + lifetime) },
  }, { returnDocument: 'after' });
  res.set('Cache-Control', 'no-store');
  if (!user) return res.status(401).json({ message: 'Session expirée' });
  const token = signToken(user);
  res.cookie(cookieName, secret, { ...options, maxAge: lifetime });
  return res.json({ token, user: publicUser(user) });
}

exports.refresh = async (req, res) => {
  const refreshHash = readCookie(req);
  if (!refreshHash) return res.status(401).json({ message: 'Session absente' });
  return issueSession({ refreshHash, refreshUntil: { $gt: new Date() } }, res);
};

exports.logout = async (req, res) => {
  const refreshHash = readCookie(req);
  if (refreshHash) {
    await User.updateOne({ refreshHash }, { $unset: { refreshHash: 1, refreshUntil: 1 } });
  }
  res.clearCookie(cookieName, options);
  res.sendStatus(204);
};

const signToken = (user) =>
  jwt.sign({ id: user._id, role: user.role }, process.env.JWT_SECRET, {
    expiresIn: /^(?:[1-9]|1[0-5])m$/.test(process.env.JWT_EXPIRES) ? process.env.JWT_EXPIRES : '15m',
  });

const publicUser = (u) => ({ id: u._id, nom: u.nom, email: u.email, role: u.role });

exports.register = async (req, res) => {
  const { nom, email, password } = req.body; // role is never read from the body
  if (await User.findOne({ email: String(email).toLowerCase() })) {
    return res.status(409).json({ message: 'Email déjà utilisé' });
  }
  const hash = await bcrypt.hash(String(password), bcryptCost);
  const user = await User.create({ nom, email, password: hash });
  res.status(201).json({ user: publicUser(user) });
};

exports.login = async (req, res) => {
  const { email, password } = req.body;
  const user = await User.findOne({ email: String(email).toLowerCase() }).select('+password');
  const ok = user && (await bcrypt.compare(String(password), user.password));
  // same message for unknown email and wrong password
  if (!ok) return res.status(401).json({ message: 'Identifiants incorrects' });
  return issueSession({ _id: user._id }, res);
};

exports.me = async (req, res) => {
  const user = await User.findById(req.user.id);
  if (!user) return res.status(401).json({ message: 'Utilisateur introuvable' });
  res.json({ user: publicUser(user) });
};