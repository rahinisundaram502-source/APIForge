const mongoose = require('mongoose');

const requestSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    collectionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Collection',
      required: true,
      index: true,
    },
    name: { type: String, required: true, trim: true },
    method: { type: String, required: true, enum: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] },
    url: { type: String, required: true, trim: true },
    queryParams: { type: mongoose.Schema.Types.Mixed, default: [] },
    headers: { type: mongoose.Schema.Types.Mixed, default: [] },
    bearerToken: { type: String, default: '' },
    body: { type: String, default: '' },
    lastResponse: { type: mongoose.Schema.Types.Mixed, default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Request', requestSchema);
