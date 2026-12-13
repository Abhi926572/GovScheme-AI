/**
 * MongoDB Connection & Bit-Level Collection Manager
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MongoClient } from 'mongodb';
import { MongoMemoryServer } from 'mongodb-memory-server';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, '.mongo-data');

let client = null;
let db = null;
let mongod = null;
let connectionMode = 'uninitialized';

export async function connectMongo() {
  if (db) return { db, connectionMode };

  const uri = process.env.MONGODB_URI;
  if (uri) {
    client = new MongoClient(uri);
    await client.connect();
    db = client.db(process.env.MONGODB_DB || 'gov_fraud_bitstore');
    connectionMode = 'external-mongodb';
  } else {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    mongod = await MongoMemoryServer.create({
      instance: {
        dbName: 'gov_fraud_bitstore',
        dbPath: DATA_DIR,
        storageEngine: 'wiredTiger',
      },
    });
    const memUri = mongod.getUri();
    client = new MongoClient(memUri);
    await client.connect();
    db = client.db('gov_fraud_bitstore');
    connectionMode = 'embedded-mongod-wiredTiger';
  }

  const col = db.collection('bit_applications');
  await col.createIndex({ appId: 1 }, { unique: true });
  await col.createIndex({ createdAt: -1 });

  return { db, connectionMode };
}

export function getBitCollection() {
  if (!db) throw new Error('MongoDB not connected yet');
  return db.collection('bit_applications');
}

export function getDbInfo() {
  return {
    connected: Boolean(db),
    mode: connectionMode,
    database: 'gov_fraud_bitstore',
    collection: 'bit_applications',
    memoryUnit: 'bits',
  };
}

export async function closeMongo() {
  if (client) await client.close();
  if (mongod) await mongod.stop();
}
