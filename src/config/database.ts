import { MongoClient, Db } from 'mongodb';
import { logger } from './logger';

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/discord-alt';

let db: Db;
let client: MongoClient;

export async function connectDatabase(): Promise<Db> {
    try {
        client = new MongoClient(MONGODB_URI);
        await client.connect();

        db = client.db();

        logger.info({ uri: MONGODB_URI.replace(/\/\/.*@/, '//***@') }, 'Connected to MongoDB');

        // Create indexes
        await createIndexes();

        return db;
    } catch (error) {
        logger.error({ error }, 'Failed to connect to MongoDB');
        throw error;
    }
}

async function createIndexes() {
    // Files collection indexes
    await db.collection('files').createIndex({ uploaderId: 1 });
    await db.collection('files').createIndex({ messageId: 1 });
    await db.collection('files').createIndex({ createdAt: -1 });
    await db.collection('files').createIndex({ category: 1 });

    logger.info('Database indexes created');
}

export function getDatabase(): Db {
    if (!db) {
        throw new Error('Database not initialized. Call connectDatabase() first.');
    }
    return db;
}

export async function closeDatabase(): Promise<void> {
    if (client) {
        await client.close();
        logger.info('MongoDB connection closed');
    }
}
