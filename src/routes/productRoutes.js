const router = require('express').Router();
const c = require('../controllers/productController');
const wrap = require('../middlewares/wrap');
const validate = require('../middlewares/validate');
const validateObjectId = require('../middlewares/validateObjectId');
const auth = require('../middlewares/auth');
const authorize = require('../middlewares/authorize');
const { createRules, updateRules } = require('../middlewares/productValidators');

// Public
const { query } = require('express-validator');
const priceBound = name => query(name).optional().isString().bail()
  .isFloat({ min: 0 }).bail().custom(value => Number.isFinite(Number(value)))
  .withMessage('Prix non valide');

router.get('/',
  priceBound('minPrice'), priceBound('maxPrice'),
  query('fullText').optional().isString().bail().isIn(['true', 'false']),
  query('inStock').optional().isIn(['true', 'false']).isString(),
  query(['q', 'category', 'sort']).optional().isString(),
  validate, wrap(c.list));
router.get('/categories', wrap(c.categories)); // BEFORE /:id
router.get('/archived', auth, authorize('admin'), wrap(c.archived));
router.patch('/:id/restore', auth, authorize('admin'), validateObjectId, wrap(c.restore));
router.get('/:id', validateObjectId, wrap(c.getOne));

// Admin only
router.post('/', auth, authorize('admin'), createRules, validate, wrap(c.create));
router.put('/:id', auth, authorize('admin'), validateObjectId, updateRules, validate, wrap(c.update));
router.delete('/:id', auth, authorize('admin'), validateObjectId, wrap(c.remove));

module.exports = router;
