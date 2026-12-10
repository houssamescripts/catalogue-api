const User = require('../models/User');

exports.listUsers = async (req, res) => {
  const users = await User.find().sort('-createdAt'); // password is select:false
  res.json({ data: users });
};