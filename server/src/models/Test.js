const mongoose = require('mongoose');

const testSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    requestId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Request',
      required: true,
      index: true,
    },
    name: { type: String, required: true, trim: true },
    type: {
      type: String,
      required: true,
      enum: ['status_equals', 'time_below', 'json_exists', 'json_equals'],
    },
    fieldPath: { type: String, default: '' },
    expectedValue: { type: String, default: '' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Test', testSchema);
