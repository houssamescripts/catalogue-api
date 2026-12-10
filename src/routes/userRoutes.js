const router = require('express').Router();
const wrap = require('../middlewares/wrap');
const auth = require('../middlewares/auth');
const authorize = require('../middlewares/authorize');
const { listUsers } = require('../controllers/userController');

router.get('/', auth, authorize('admin'), wrap(listUsers));

module.exports = router;