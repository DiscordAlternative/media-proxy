import { Elysia, t } from 'elysia';
import { getCachedImage, cacheImage } from '../config/redis';
import { getImageWorkerPool } from '../workers/worker-pool';
import { generateFileId } from '../utils/file-utils';
import { logger } from '../config/logger';

const ALLOWED_DOMAINS = [
    'tenor.com',
    'media.tenor.com',
    'giphy.com',
    'media.giphy.com',
    'i.giphy.com',
    'media0.giphy.com',
    'media1.giphy.com',
    'media2.giphy.com',
    'media3.giphy.com',
    'media4.giphy.com',
    'githubusercontent.com',
    'discordapp.com',
    'cdn.discordapp.com',
];

function isAllowedDomain(url: string): boolean {
    try {
        const urlObj = new URL(url);
        return ALLOWED_DOMAINS.some((domain) =\u003e urlObj.hostname.endsWith(domain));
    } catch {
        return false;
    }
}

export const proxyRoutes = new Elysia({ prefix: '/proxy' }).get(
    '/',
    async({ query, set }) =\u003e {
        const { url, width, height } = query;

        if(!url) {
            set.status = 400;
            return { error: 'URL parameter is required' };
        }

        // Validate domain
        if(!isAllowedDomain(url)) {
        set.status = 403;
return { error: 'Domain not allowed' };
        }

const cacheKey = `proxy:${url}:${width || ''}:${height || ''}`;

try {
    // Check cache
    const cached = await getCachedImage(cacheKey);
    if (cached) {
        set.headers['Content-Type'] = 'image/webp';
        set.headers['Cache-Control'] = 'public, max-age=86400';
        return cached;
    }

    // Fetch external image
    const response = await fetch(url);
    if (!response.ok) {
        set.status = response.status;
        return { error: 'Failed to fetch external image' };
    }

    const buffer = Buffer.from(await response.arrayBuffer());

    // Process with worker
    const workerPool = getImageWorkerPool();
    const operations: any[] = [];

    if (width || height) {
        operations.push({
            type: 'resize',
            width: width ? parseInt(width) : undefined,
            height: height ? parseInt(height) : undefined,
        });
    }

    operations.push({ type: 'format', format: 'webp', quality: 80 });

    const processed = await workerPool.process({
        id: generateFileId(),
        input: buffer,
        operations,
    });

    // Cache for 24 hours
    await cacheImage(cacheKey, processed, 86400);

    logger.debug({ url, width, height }, 'Proxied and cached image');

    set.headers['Content-Type'] = 'image/webp';
    set.headers['Cache-Control'] = 'public, max-age=86400';

    return processed;
} catch (error: any) {
    logger.error({ error, url }, 'Failed to proxy image');
    set.status = 500;
    return { error: 'Failed to proxy image', message: error.message };
}
    },
{
    query: t.Object({
        url: t.String(),
        width: t.Optional(t.String()),
        height: t.Optional(t.String()),
    }),
    }
);
