const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const User = require('../models/User');

const signToken = (user) =>
  jwt.sign({ id: user._id, role: user.role }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES || '1h',
  });

const publicUser = (u) => ({ id: u._id, nom: u.nom, email: u.email, role: u.role });

exports.register = async (req, res) => {
  const { nom, email, password } = req.body; // role is never read from the body
  if (await User.findOne({ email: email.toLowerCase() })) {
    return res.status(409).json({ message: 'Email déjà utilisé' });
  }
  const hash = await bcrypt.hash(password, 10);
  const user = await User.create({ nom, email, password: hash });
  res.status(201).json({ user: publicUser(user) });
};

exports.login = async (req, res) => {
  const { email, password } = req.body;
  const user = await User.findOne({ email: email.toLowerCase() }).select('+password');
  const ok = user && (await bcrypt.compare(password, user.password));
  // same message for unknown email and wrong password
  if (!ok) return res.status(401).json({ message: 'Identifiants incorrects' });
  res.json({ token: signToken(user), user: publicUser(user) });
};

exports.me = async (req, res) => {
  const user = await User.findById(req.user.id);
  if (!user) return res.status(401).json({ message: 'Utilisateur introuvable' });
  res.json({ user: publicUser(user) });
};