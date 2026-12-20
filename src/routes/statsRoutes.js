const router = require('express').Router();
const { query } = require('express-validator');
const auth = require('../middlewares/auth');
const authorize = require('../middlewares/authorize');
const validate = require('../middlewares/validate');
const wrap = require('../middlewares/wrap');
const stats = require('../controllers/statsController');

router.use(auth, authorize('admin'));
router.get('/top-customers', wrap(stats.topCustomers));
router.get('/sales-by-category', wrap(stats.salesByCategory));
router.get('/monthly-revenue',
  query('year').optional().isString().bail().matches(/^[1-9]\d{3}$/).withMessage('Année sur quatre chiffres'),
  validate, wrap(stats.monthlyRevenue));

module.exports = router;
