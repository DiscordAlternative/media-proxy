import { Elysia } from 'elysia';
import { jwt } from '@elysiajs/jwt';
import { cors } from '@elysiajs/cors';
import { connectDatabase } from './config/database';
import { connectRedis } from './config/redis';
import { logger } from './config/logger';

// Routes
import { uploadRoutes } from './routes/upload';
import { fileRoutes } from './routes/files';
import { proxyRoutes } from './routes/proxy';
import { gifRoutes } from './routes/gifs';

const PORT = process.env.PORT || 3002;
const JWT_SECRET = process.env.JWT_SECRET || 'change-this-secret-key';
const CORS_ORIGIN = process.env.CORS_ORIGIN || 'http://localhost:3000';

// Initialize database connections
await connectDatabase();
await connectRedis();

const app = new Elysia()
    // CORS configuration
    .use(
        cors({
            origin: CORS_ORIGIN,
            methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
            credentials: true,
            allowedHeaders: ['Content-Type', 'Authorization'],
        })
    )

    // JWT plugin
    .use(
        jwt({
            name: 'jwt',
            secret: JWT_SECRET,
        })
    )

    // Health check
    .get('/health', () =\u003e({
        status: 'ok',
        service: 'media-proxy',
        timestamp: new Date().toISOString(),
    }))

    // API Routes
    .use(uploadRoutes)
    .use(fileRoutes)
    .use(proxyRoutes)
    .use(gifRoutes)

    // Global error handler
    .onError(({ code, error, set }) =\u003e {
        logger.error({ code, error: error.message, stack: error.stack }, 'Request error');

        if(code === 'VALIDATION') {
            set.status = 422;
return {
    error: 'Validation Error',
    message: error.message,
};
        }

if (code === 'NOT_FOUND') {
    set.status = 404;
    return {
        error: 'Not Found',
        message: 'The requested resource was not found',
    };
}

if (error.message === 'Unauthorized') {
    set.status = 401;
    return {
        error: 'Unauthorized',
        message: 'Invalid or expired token',
    };
}

// Generic server error
set.status = 500;
return {
    error: 'Internal Server Error',
    message: process.env.NODE_ENV === 'production' ? 'An error occurred' : error.message,
};
    })

    .listen(PORT);

logger.info(
    { port: PORT, hostname: app.server?.hostname },
    `🖼️  Media Proxy Service is running at ${app.server?.hostname}:${app.server?.port}`
);
