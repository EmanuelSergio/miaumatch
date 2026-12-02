import { MongoClient } from 'mongodb';

const url = process.env.MONGO_URL || 'mongodb://localhost:27017';
const dbName = process.env.MONGO_DB || 'miaumatch';

const client = new MongoClient(url);
export let db;
export const col = {};

export async function conectar() {
  await client.connect();
  db = client.db(dbName);
  col.users = db.collection('users');
  col.cats = db.collection('cats');
  col.swipes = db.collection('swipes');
  col.matches = db.collection('matches');

  // Índices
  await col.users.createIndex({ username: 1 }, { unique: true });
  // Um usuário só pode avaliar cada gato uma vez (índice único composto)
  await col.swipes.createIndex({ userId: 1, catId: 1 }, { unique: true });
  await col.swipes.createIndex({ catId: 1, tipo: 1 });
  await col.matches.createIndex({ userId: 1, criadoEm: -1 });
  await col.cats.createIndex({ likes: -1 });

  console.log(`MongoDB conectado em ${url}/${dbName}`);
}
