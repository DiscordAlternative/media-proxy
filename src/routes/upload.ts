import { Elysia, t } from 'elysia';
import { ObjectId } from 'mongodb';
import { authMiddleware } from '../middleware/auth';
import { getDatabase } from '../config/database';
import { logger } from '../config/logger';
import { validateFile, verifyFileType, isImage, FileCategory } from '../utils/validation';
import { generateFileId, sanitizeFilename } from '../utils/file-utils';
import { uploadToS3 } from '../storage/s3';
import { generateVariants, getImageMetadata, optimizeImage } from '../utils/image-processing';
import { FileMetadata } from '../models/file';

export const uploadRoutes = new Elysia({ prefix: '/upload' })
    .use(authMiddleware)
    .post(
        '/',
        async({ body, user, set }) =\u003e {
        const { file, category, channelId, messageId } = body;

        // Validate file
        const validation = validateFile(file, category as FileCategory);
        if(!validation.valid) {
            set.status = 400;
return { error: validation.error };
            }

// Read file buffer
const originalBuffer = Buffer.from(await file.arrayBuffer());

// Verify file type (security check)
if (!verifyFileType(originalBuffer, file.type)) {
    set.status = 400;
    return { error: 'File type verification failed. File may be corrupted or spoofed.' };
}

const fileId = generateFileId();
const sanitizedFilename = sanitizeFilename(file.name);

try {
    let processedBuffer = originalBuffer;
    let finalContentType = file.type;
    let metadata: any = undefined;
    let variants: any = undefined;

    // Process images
    if (isImage(file.type)) {
        // Optimize and convert to WebP
        processedBuffer = await optimizeImage(originalBuffer, 'webp');
        finalContentType = 'image/webp';

        // Extract metadata
        metadata = await getImageMetadata(processedBuffer);

        // Generate variants for certain categories
        if (['avatar', 'banner', 'attachment'].includes(category)) {
            variants = await generateVariants(processedBuffer, fileId, category);
        }
    }

    // Upload to S3
    const s3Key = `${category}/${fileId}/${sanitizedFilename}`;
    const url = await uploadToS3(s3Key, processedBuffer, finalContentType);

    // Save metadata to database
    const db = getDatabase();
    const fileMetadata: FileMetadata = {
        _id: new ObjectId(fileId),
        uploaderId: new ObjectId(user.userId),
        filename: sanitizedFilename,
        originalFilename: file.name,
        size: processedBuffer.length,
        contentType: finalContentType,
        url,
        category: category as any,
        metadata,
        variants,
        channelId: channelId ? new ObjectId(channelId) : undefined,
        messageId: messageId ? new ObjectId(messageId) : undefined,
        createdAt: new Date(),
    };

    await db.collection('files').insertOne(fileMetadata);

    logger.info(
        {
            fileId,
            category,
            size: processedBuffer.length,
            uploaderId: user.userId,
        },
        'File uploaded successfully'
    );

    set.status = 201;
    return {
        id: fileId,
        url,
        filename: sanitizedFilename,
        size: processedBuffer.length,
        contentType: finalContentType,
        width: metadata?.width,
        height: metadata?.height,
        variants,
    };
} catch (error: any) {
    logger.error({ error, fileId }, 'File upload failed');
    set.status = 500;
    return { error: 'File upload failed', message: error.message };
}
        },
{
    body: t.Object({
        file: t.File(),
        category: t.Union([
            t.Literal('avatar'),
            t.Literal('banner'),
            t.Literal('attachment'),
            t.Literal('emoji'),
        ]),
        channelId: t.Optional(t.String()),
        messageId: t.Optional(t.String()),
    }),
        }
    );
