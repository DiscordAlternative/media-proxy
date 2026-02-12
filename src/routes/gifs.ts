import { Elysia, t } from 'elysia';
import { getRedis } from '../config/redis';
import { logger } from '../config/logger';

const TENOR_API_KEY = process.env.TENOR_API_KEY;
const GIPHY_API_KEY = process.env.GIPHY_API_KEY;

export const gifRoutes = new Elysia({ prefix: '/gifs' }).get(
    '/search',
    async({ query, set }) =\u003e {
    const { q, limit = '20' } = query;

    if(!q) {
        set.status = 400;
        return { error: 'Query parameter "q" is required' };
    }

        const limitNum = parseInt(limit);
    const cacheKey = `gif:search:${q}:${limitNum}`;

    try {
        const redis = getRedis();

        // Check cache
        const cached = await redis.get(cacheKey);
        if(cached) {
            return JSON.parse(cached);
        }

            let results: any[] = [];

        // Try Tenor first if API key is available
        if(TENOR_API_KEY) {
            try {
                const response = await fetch(
                    `https://tenor.googleapis.com/v2/search?q=${encodeURIComponent(
                        q
                    )}&key=${TENOR_API_KEY}&limit=${limitNum}`
                );

                if (response.ok) {
                    const data = await response.json();
                    results = data.results.map((gif: any) =\u003e({
                        id: gif.id,
                        title: gif.content_description || gif.title,
                        url: `/proxy?url=${encodeURIComponent(gif.media_formats.gif.url)}`,
                        preview: `/proxy?url=${encodeURIComponent(gif.media_formats.tinygif.url)}`,
                        width: gif.media_formats.gif.dims[0],
                        height: gif.media_formats.gif.dims[1],
                        size: gif.media_formats.gif.size,
                    }));
                }
            } catch (error) {
                logger.warn({ error }, 'Tenor API request failed');
            }
        }

            // Fallback to GIPHY if Tenor failed or no key
            if(results.length === 0 && GIPHY_API_KEY) {
        try {
            const response = await fetch(
                `https://api.giphy.com/v1/gifs/search?api_key=${GIPHY_API_KEY}&q=${encodeURIComponent(
                    q
                )}&limit=${limitNum}`
            );

if (response.ok) {
    const data = await response.json();
    results = data.data.map((gif: any) =\u003e({
        id: gif.id,
        title: gif.title,
        url: `/proxy?url=${encodeURIComponent(gif.images.original.url)}`,
        preview: `/proxy?url=${encodeURIComponent(gif.images.preview_gif.url)}`,
        width: parseInt(gif.images.original.width),
        height: parseInt(gif.images.original.height),
        size: parseInt(gif.images.original.size || '0'),
    }));
}
                } catch (error) {
    logger.warn({ error }, 'GIPHY API request failed');
}
            }

if (results.length === 0) {
    set.status = 503;
    return {
        error: 'GIF search service unavailable',
        message: 'Please configure TENOR_API_KEY or GIPHY_API_KEY',
    };
}

const response = { results };

// Cache for 1 hour
await redis.setEx(cacheKey, 3600, JSON.stringify(response));

logger.debug({ query: q, count: results.length }, 'GIF search completed');

return response;
        } catch (error: any) {
    logger.error({ error, query: q }, 'GIF search failed');
    set.status = 500;
    return { error: 'GIF search failed', message: error.message };
}
    },
{
    query: t.Object({
        q: t.String(),
        limit: t.Optional(t.String()),
    }),
    }
);
