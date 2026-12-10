const loginLimiter = require('../middlewares/loginLimiter');
const router = require('express').Router();
const { body } = require('express-validator');
const wrap = require('../middlewares/wrap');
const validate = require('../middlewares/validate');
const auth = require('../middlewares/auth');
const { register, login, me } = require('../controllers/authController');


router.post(
  '/register',
  [
    body('nom').trim().notEmpty().withMessage('Nom obligatoire'),
    body('email').isEmail().withMessage('Email invalide'),
    body('password').isLength({ min: 8 }).withMessage('8 caractères minimum'),
  ],
  validate,
  wrap(register)
);

router.post(
  '/login',
  loginLimiter,
  [body('email').isEmail(), body('password').notEmpty()],
  validate,
  wrap(login)
);

router.get('/me', auth, wrap(me));

module.exports = router;