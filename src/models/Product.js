const mongoose = require('mongoose');

const productSchema = new mongoose.Schema(
  {
    deletedAt: { type: Date, default: null, select: false },
    title: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    category: { type: String, required: true, trim: true, index: true },
    price: { type: Number, required: true, min: 0 },
    stock: { type: Number, required: true, min: 0, default: 0 },
    ratingCount: { type: Number, min: 0, default: 0 },
    rating: { type: Number, min: 0, max: 5, default: 0 },
    thumbnail: { type: String, default: '' },
  },
  { timestamps: true }
);

productSchema.index(
  { title: 'text', description: 'text' },
  { name: 'product_text', weights: { title: 5, description: 1 } }
);

module.exports = mongoose.model('Product', productSchema);
