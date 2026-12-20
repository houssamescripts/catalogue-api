const router = require('express').Router();
const auth = require('../middlewares/auth');
const id = require('../middlewares/validateObjectId');
const wrap = require('../middlewares/wrap');
const favorites = require('../controllers/favoriteController');

router.get('/me/favorites', auth, wrap(favorites.list));
router.post('/me/favorites/:id', auth, id, wrap(favorites.add));
router.delete('/me/favorites/:id', auth, id, wrap(favorites.remove));

module.exports = router;
