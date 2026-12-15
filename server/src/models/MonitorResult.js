const mongoose = require('mongoose');

const monitorResultSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  monitorId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Monitor',
    required: true,
    index: true,
  },
  statusCode: { type: Number, default: null },
  responseTimeMs: { type: Number, required: true },
  isUp: { type: Boolean, required: true },
  errorMessage: { type: String, default: '' },
  checkedAt: { type: Date, default: Date.now },
});

module.exports = mongoose.model('MonitorResult', monitorResultSchema);
