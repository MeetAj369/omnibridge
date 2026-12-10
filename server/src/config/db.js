import mongoose from 'mongoose';

let dbState = {
  connected: false,
  mode: 'memory',
  uriConfigured: false,
  error: null
};

export async function connectDatabase() {
  const uri = (process.env.MONGODB_URI || '').trim();
  if (!uri) {
    dbState = {
      connected: false,
      mode: 'memory',
      uriConfigured: false,
      error: 'MONGODB_URI not set (using built-in Local Memory Fallback)'
    };
    return dbState;
  }

  try {
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 4500
    });
    dbState = {
      connected: true,
      mode: 'mongodb',
      uriConfigured: true,
      error: null
    };
  } catch (err) {
    dbState = {
      connected: false,
      mode: 'memory',
      uriConfigured: true,
      error: err.message
    };
  }

  return dbState;
}

export function getDatabaseState() {
  return dbState;
}
