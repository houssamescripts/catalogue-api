function hasForbiddenKey(input) {
  const stack = [input];
  while (stack.length) {
    const value = stack.pop();
    if (!value || typeof value !== 'object') continue;
    for (const key of Object.keys(value)) {
      // Express peut conserver les crochets des paramètres imbriqués dans la clé.
      if (key.includes('.') || key.startsWith('$') || key.includes('[$')) return true;
      stack.push(value[key]);
    }
  }
  return false;
}

module.exports = function sanitize(req, res, next) {
  if (hasForbiddenKey(req.body) || hasForbiddenKey(req.query)) {
    return res.status(400).json({ message: 'Clé de requête interdite' });
  }
  next();
};
