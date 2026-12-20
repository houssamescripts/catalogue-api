const router = require('express').Router();
const { body } = require('express-validator');
const wrap = require('../middlewares/wrap');
const validate = require('../middlewares/validate');
const validateObjectId = require('../middlewares/validateObjectId');
const auth = require('../middlewares/auth');
const c = require('../controllers/orderController');

router.use(auth); // every order route requires a login

router.post(
  '/',
  [
    body('items').isArray({ min: 1 }).withMessage('Panier vide'),
    body('items.*.productId').isString().bail().isMongoId().withMessage('productId invalide'),
    body('items.*.quantity').custom(v => typeof v === 'number' || typeof v === 'string').bail().isInt({ min: 1 }).withMessage('Quantité invalide').toInt(),
  ],
  validate,
  wrap(c.create)
);
router.get('/', wrap(c.list));
router.get('/:id', validateObjectId, wrap(c.getOne));

module.exports = router;