const mongoose = require('mongoose');

const testResultSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  requestId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Request',
    required: true,
    index: true,
  },
  testId: { type: mongoose.Schema.Types.ObjectId, ref: 'Test', required: true, index: true },
  passed: { type: Boolean, required: true },
  actualValue: { type: String, default: '' },
  responseTimeMs: { type: Number, default: 0 },
  message: { type: String, default: '' },
  executedAt: { type: Date, default: Date.now },
});

module.exports = mongoose.model('TestResult', testResultSchema);
