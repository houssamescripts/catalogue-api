const { body } = require('express-validator');

const productRules = (isUpdate = false) => {
  const opt = (chain) => (isUpdate ? chain.optional() : chain);
  return [
    opt(body('title')).trim().notEmpty().withMessage('Le titre est obligatoire'),
    opt(body('category')).trim().notEmpty().withMessage('La catégorie est obligatoire'),
    opt(body('price')).isFloat({ min: 0 }).withMessage('Le prix doit être un nombre positif').toFloat(),
    opt(body('stock')).isInt({ min: 0 }).withMessage('Le stock doit être un entier positif').toInt(),
    body('rating').optional().isFloat({ min: 0, max: 5 }).withMessage('Note entre 0 et 5').toFloat(),
    body('description').optional().isString(),
    body('thumbnail').optional().isString(),
  ];
};

module.exports = { createRules: productRules(false), updateRules: productRules(true) };