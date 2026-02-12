import { Elysia, t } from 'elysia';
import { ObjectId } from 'mongodb';
import { getDatabase } from '../config/database';
import { getFromS3 } from '../storage/s3';
import { logger } from '../config/logger';
import { FileMetadata } from '../models/file';

export const fileRoutes = new Elysia({ prefix: '/files' })
    .get('/:fileId', async({ params, set }) =\u003e {
        const { fileId } = params;

        try {
            const db = getDatabase();
            const file = await db
                .collection\u003cFileMetadata\u003e('files')
                .findOne({ _id: new ObjectId(fileId) });

            if(!file) {
                set.status = 404;
                return { error: 'File not found' };
            }

            // Redirect to CDN URL
            set.redirect = file.url;
            set.status = 302;

            return;
        } catch(error: any) {
            logger.error({ error, fileId }, 'Failed to retrieve file');
            set.status = 500;
            return { error: 'Failed to retrieve file' };
        }
    })

    .get(
        '/:fileId/info',
        async({ params, set }) =\u003e {
        const { fileId } = params;

        try {
            const db = getDatabase();
            const file = await db
                .collection\u003cFileMetadata\u003e('files')
                    .findOne({ _id: new ObjectId(fileId) });

            if(!file) {
                set.status = 404;
                return { error: 'File not found' };
            }

                return {
                id: file._id.toString(),
                filename: file.filename,
                size: file.size,
                contentType: file.contentType,
                url: file.url,
                metadata: file.metadata,
                variants: file.variants,
                createdAt: file.createdAt,
            };
        } catch(error: any) {
            logger.error({ error, fileId }, 'Failed to get file info');
            set.status = 500;
            return { error: 'Failed to get file info' };
        }
    }
    );
