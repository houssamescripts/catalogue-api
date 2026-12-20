const loginLimiter = require('../middlewares/loginLimiter');
const router = require('express').Router();
const { body } = require('express-validator');
const wrap = require('../middlewares/wrap');
const validate = require('../middlewares/validate');
const auth = require('../middlewares/auth');
const { register, login, me, refresh, logout } = require('../controllers/authController');


router.use((req, res, next) => {
  const origin = req.get('Origin');
  if (req.method === 'POST' && origin && origin !== process.env.CLIENT_URL && origin !== req.protocol + '://' + req.get('host')) {
    return res.status(403).json({ message: 'Origine non autorisée' });
  }
  next();
});

router.post('/refresh', wrap(refresh));
router.post('/logout', wrap(logout));

router.post(
  '/register',
  [
    body('nom').isString().bail().trim().notEmpty().withMessage('Nom obligatoire'),
    body('email').isString().bail().isEmail().withMessage('Email invalide'),
    body('password').isString().bail().isLength({ min: 8 }).withMessage('8 caractères minimum'),
  ],
  validate,
  wrap(register)
);

router.post(
  '/login',
  loginLimiter,
  [body('email').isString().bail().isEmail(), body('password').isString().bail().notEmpty()],
  validate,
  wrap(login)
);

router.get('/me', auth, wrap(me));

module.exports = router;