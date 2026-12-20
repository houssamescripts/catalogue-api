// Journaliser le modèle de route, jamais le corps, les paramètres ou les cookies.
module.exports = function requestLogger(req, res, next) {
  const start = performance.now();
  res.once('finish', () => {
    const prefix = req.originalUrl.match(/^\/api\/v1\/(auth|orders|products|users|stats)\b/)?.[0] || '';
    const route = req.route?.path;
    const path = route && /^\/(products|reviews)\//.test(route)
      ? '/api/v1' + route
      : route ? prefix + route : '[hors route]';
    console.log(req.method, path, res.statusCode, Math.round(performance.now() - start) + 'ms');
  });
  next();
};
