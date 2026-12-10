const router = require('express').Router();
const c = require('../controllers/productController');
const wrap = require('../middlewares/wrap');
const validate = require('../middlewares/validate');
const validateObjectId = require('../middlewares/validateObjectId');
const auth = require('../middlewares/auth');
const authorize = require('../middlewares/authorize');
const { createRules, updateRules } = require('../middlewares/productValidators');

// Public
router.get('/', wrap(c.list));
router.get('/categories', wrap(c.categories)); // BEFORE /:id
router.get('/:id', validateObjectId, wrap(c.getOne));

// Admin only
router.post('/', auth, authorize('admin'), createRules, validate, wrap(c.create));
router.put('/:id', auth, authorize('admin'), validateObjectId, updateRules, validate, wrap(c.update));
router.delete('/:id', auth, authorize('admin'), validateObjectId, wrap(c.remove));

module.exports = router;