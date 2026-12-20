const router = require('express').Router();
const { body, query } = require('express-validator');
const auth = require('../middlewares/auth');
const id = require('../middlewares/validateObjectId');
const validate = require('../middlewares/validate');
const wrap = require('../middlewares/wrap');
const reviews = require('../controllers/reviewController');

router.get('/products/:id/reviews', id,
  query('limit').optional().isString().bail().isInt({ min: 1 }).withMessage('Limite invalide'),
  query('cursor').optional().isString().bail().isMongoId().withMessage('Curseur invalide'),
  validate, wrap(reviews.list));

router.post('/products/:id/reviews', auth, id,
  body('rating').custom(n => Number.isInteger(n) && n >= 1 && n <= 5)
    .withMessage('La note doit être un entier entre 1 et 5'),
  body('comment').optional().isString().bail().trim().isLength({ max: 500 })
    .withMessage('500 caractères maximum'),
  validate, wrap(reviews.create));

router.delete('/reviews/:id', auth, id, wrap(reviews.remove));

module.exports = router;
