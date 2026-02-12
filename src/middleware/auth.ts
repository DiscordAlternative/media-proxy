import { Elysia } from 'elysia';
import { logger } from '../config/logger';

export const authMiddleware = (app: Elysia) =\u003e
app.derive(async({ headers, jwt, set }) =\u003e {
    const authHeader = headers.authorization;

    if(!authHeader || !authHeader.startsWith('Bearer ')) {
    set.status = 401;
    throw new Error('Unauthorized');
}

const token = authHeader.replace('Bearer ', '');

try {
    const payload = await jwt.verify(token);

    if (!payload) {
        set.status = 401;
        throw new Error('Invalid or expired token');
    }

    return {
        user: {
            userId: payload.userId as string,
            email: payload.email as string,
        },
    };
} catch (error) {
    logger.error({ error }, 'JWT verification failed');
    set.status = 401;
    throw new Error('Unauthorized');
}
    });
