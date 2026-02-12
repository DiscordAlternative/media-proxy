import { S3Client, PutObjectCommand, GetObjectCommand } from '@aws-sdk/client-s3';
import { logger } from '../config/logger';

const S3_ENDPOINT = process.env.S3_ENDPOINT;
const S3_REGION = process.env.S3_REGION || 'us-east-1';
const S3_ACCESS_KEY = process.env.S3_ACCESS_KEY!;
const S3_SECRET_KEY = process.env.S3_SECRET_KEY!;
const S3_BUCKET = process.env.S3_BUCKET || 'discord-alt-media';
const S3_FORCE_PATH_STYLE = process.env.S3_FORCE_PATH_STYLE === 'true';
const CDN_URL = process.env.CDN_URL || `https://${S3_BUCKET}.s3.${S3_REGION}.amazonaws.com`;

const s3Client = new S3Client({
    region: S3_REGION,
    endpoint: S3_ENDPOINT,
    credentials: {
        accessKeyId: S3_ACCESS_KEY,
        secretAccessKey: S3_SECRET_KEY,
    },
    forcePathStyle: S3_FORCE_PATH_STYLE, // Required for MinIO
});

export async function uploadToS3(
    key: string,
    body: Buffer,
    contentType: string
): Promise<string> {
    try {
        await s3Client.send(
            new PutObjectCommand({
                Bucket: S3_BUCKET,
                Key: key,
                Body: body,
                ContentType: contentType,
                CacheControl: 'public, max-age=31536000', // 1 year
            })
        );

        const url = `${CDN_URL}/${key}`;
        logger.debug({ key, contentType }, 'Uploaded file to S3');

        return url;
    } catch (error) {
        logger.error({ error, key }, 'Failed to upload to S3');
        throw error;
    }
}

export async function getFromS3(key: string): Promise<Buffer> {
    try {
        const response = await s3Client.send(
            new GetObjectCommand({
                Bucket: S3_BUCKET,
                Key: key,
            })
        );

        const chunks: Uint8Array[] = [];
        for await (const chunk of response.Body as any) {
            chunks.push(chunk);
        }

        return Buffer.concat(chunks);
    } catch (error) {
        logger.error({ error, key }, 'Failed to get from S3');
        throw error;
    }
}

export function generateCDNUrl(key: string): string {
    return `${CDN_URL}/${key}`;
}
