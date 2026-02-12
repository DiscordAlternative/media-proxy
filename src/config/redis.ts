import { createClient, RedisClientType } from 'redis';
import { logger } from './logger';

const REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379';

let redisClient: RedisClientType;

export async function connectRedis(): Promise<RedisClientType> {
    try {
        redisClient = createClient({
            url: REDIS_URL,
        });

        redisClient.on('error', (err) => {
            logger.error({ error: err }, 'Redis connection error');
        });

        await redisClient.connect();

        logger.info({ url: REDIS_URL }, 'Connected to Redis');

        return redisClient;
    } catch (error) {
        logger.error({ error }, 'Failed to connect to Redis');
        throw error;
    }
}

export function getRedis(): RedisClientType {
    if (!redisClient) {
        throw new Error('Redis not initialized. Call connectRedis() first.');
    }
    return redisClient;
}

// Cache helpers
export async function getCachedImage(key: string): Promise<Buffer | null> {
    const cached = await redisClient.get(key);
    if (!cached) return null;

    return Buffer.from(cached, 'base64');
}

export async function cacheImage(key: string, buffer: Buffer, ttl: number): Promise<void> {
    await redisClient.setEx(key, ttl, buffer.toString('base64'));
}

export async function closeRedis(): Promise<void> {
    if (redisClient) {
        await redisClient.quit();
        logger.info('Redis connection closed');
    }
}
