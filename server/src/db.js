const mongoose = require('mongoose');

const DEFAULT_MONGODB_URI = 'mongodb://127.0.0.1:27017/apiforge';

/**
 * Connects to MongoDB using MONGODB_URI from .env or the local default.
 */
async function connectDB() {
  const uri = process.env.MONGODB_URI || DEFAULT_MONGODB_URI;
  await mongoose.connect(uri);
  console.log(`Connected to MongoDB at ${uri}`);
}

/**
 * Validates that a value is a 24-character hex MongoDB ObjectId string.
 */
function isValidObjectId(id) {
  return typeof id === 'string' && /^[0-9a-fA-F]{24}$/.test(id) && mongoose.isValidObjectId(id);
}

module.exports = {
  connectDB,
  isValidObjectId,
  DEFAULT_MONGODB_URI,
};
