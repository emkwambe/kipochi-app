// src/lib/redis.ts
import Redis from 'ioredis';

let redis: Redis;

const redisUrl = process.env.REDIS_URL;

if (!redisUrl) {
  console.warn(
    'REDIS_URL environment variable is not set. Redis client will not be initialized. ' +
    'For local development, you can set it to "redis://localhost:6379". ' +
    'Ensure a Redis server is running and accessible at this URL.'
  );
  // Provide a mock client or throw an error if Redis is critical
  // For now, we'll let `redis` be undefined if URL is not set.
  // Operations using `redis` should check if it's defined.
} else {
  try {
    redis = new Redis(redisUrl, {
      maxRetriesPerRequest: 3, // Optional: configure retry strategy
      connectTimeout: 10000,    // Optional: 10 seconds connection timeout
      lazyConnect: true,        // Optional: connect only when a command is issued
      // Add other ioredis options here if needed, e.g., TLS for cloud Redis
    });

    redis.on('connect', () => {
      console.info('Successfully connected to Redis server.');
    });

    redis.on('error', (err) => {
      console.error('Redis connection error:', err);
      // Depending on your error handling strategy, you might want to:
      // - Set a flag to disable Redis-dependent features
      // - Attempt to reconnect with a backoff strategy (ioredis handles some retries)
      // - Terminate the application if Redis is critical and cannot connect
    });

    // It's good practice to gracefully close the connection when the app shuts down
    // This might be handled differently in a Next.js serverless environment
    // For long-running servers, you might do:
    // process.on('SIGINT', () => redis.quit());
    // process.on('SIGTERM', () => redis.quit());

  } catch (error) {
    console.error('Failed to initialize Redis client:', error);
    // `redis` will remain undefined
  }
}

export { redis }; // Export the client instance (might be undefined)

// Example usage (you would import `redis` in your services/actions):
/*
import { redis } from '@/lib/redis';

async function getCachedData(key: string) {
  if (!redis) {
    console.warn('Redis client not available, skipping cache for key:', key);
    return null; // Or fetch from primary data source
  }
  try {
    const data = await redis.get(key);
    return data ? JSON.parse(data) : null;
  } catch (error) {
    console.error('Error fetching from Redis cache for key:', key, error);
    return null; // Or fetch from primary data source
  }
}

async function setCachedData(key: string, value: any, ttlSeconds: number = 3600) {
  if (!redis) {
    console.warn('Redis client not available, skipping cache set for key:', key);
    return;
  }
  try {
    await redis.set(key, JSON.stringify(value), 'EX', ttlSeconds);
  } catch (error) {
    console.error('Error setting Redis cache for key:', key, error);
  }
}
*/
