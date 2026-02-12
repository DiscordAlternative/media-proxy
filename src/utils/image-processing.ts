import sharp from 'sharp';
import { logger } from '../config/logger';
import { uploadToS3, generateCDNUrl } from '../storage/s3';
import { getImageWorkerPool } from '../workers/worker-pool';
import { generateFileId } from '../utils/file-utils';

interface VariantSize {
    width: number;
    height: number;
}

const VARIANT_SIZES: Record\u003cstring, VariantSize\u003e = {
    thumbnail: { width: 150, height: 150 },
    small: { width: 400, height: 400 },
    medium: { width: 800, height: 800 },
    large: { width: 1920, height: 1920 },
};

export async function generateVariants(
    originalBuffer: Buffer,
    fileId: string,
    category: string
): Promise\u003cRecord\u003cstring, string\u003e\u003e {
    const workerPool = getImageWorkerPool();
    const urls: Record\u003cstring, string\u003e = {};

    try {
        for (const [variantName, size] of Object.entries(VARIANT_SIZES)) {
            const processed = await workerPool.process({
                id: `${fileId}_${variantName}`,
                input: originalBuffer,
                operations: [
                    { type: 'resize', width: size.width, height: size.height },
                    { type: 'format', format: 'webp', quality: 85 },
                ],
            });

            const s3Key = `${category}/${fileId}/variants/${variantName}.webp`;
            const url = await uploadToS3(s3Key, processed, 'image/webp');

            urls[variantName] = url;
        }

        logger.debug({ fileId, variants: Object.keys(urls) }, 'Generated image variants');
        return urls;
    } catch (error) {
        logger.error({ error, fileId }, 'Failed to generate variants');
        throw error;
    }
}

export async function getImageMetadata(buffer: Buffer) {
    try {
        const metadata = await sharp(buffer).metadata();

        return {
            width: metadata.width,
            height: metadata.height,
            format: metadata.format,
            size: metadata.size,
            hasAlpha: metadata.hasAlpha,
            orientation: metadata.orientation,
        };
    } catch (error) {
        logger.error({ error }, 'Failed to extract image metadata');
        return undefined;
    }
}

export async function optimizeImage(buffer: Buffer, format: 'webp' | 'jpeg' = 'webp'): Promise\u003cBuffer\u003e {
    const workerPool = getImageWorkerPool();

    const processed = await workerPool.process({
        id: generateFileId(),
        input: buffer,
        operations: [
            { type: 'optimize' },
            { type: 'format', format, quality: 85 },
        ],
    });

    return processed;
}
