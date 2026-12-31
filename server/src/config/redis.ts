import { createClient } from 'redis';

type RedisConnection = ReturnType<typeof createClient>;
let redis: RedisConnection | null = null;
let connectPromise: Promise<RedisConnection | null> | null = null;

export async function getRedis(): Promise<RedisConnection | null> {
  if (!process.env.REDIS_URL) return null;
  if (redis?.isOpen) return redis;
  if (connectPromise) return connectPromise;
  const client = createClient({ url: process.env.REDIS_URL });
  client.on('error', (error) => console.warn('Redis connection:', error.message));
  connectPromise = client.connect().then(() => {
    redis = client;
    return client;
  }).catch((error) => {
    console.warn('Redis is unavailable; using the database for cart reads:', error.message);
    return null;
  }).finally(() => { connectPromise = null; });
  return connectPromise;
}

export async function closeRedis() {
  if (redis?.isOpen) await redis.quit();
  redis = null;
}
