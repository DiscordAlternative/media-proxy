import { ObjectId } from 'mongodb';

export interface FileMetadata {
    _id: ObjectId;
    uploaderId: ObjectId;
    filename: string;
    originalFilename: string;
    size: number;
    contentType: string;
    url: string;
    category: 'avatar' | 'banner' | 'attachment' | 'emoji';
    metadata?: {
        width?: number;
        height?: number;
        duration?: number;
        format?: string;
    };
    variants?: {
        thumbnail: string;
        small: string;
        medium: string;
        large: string;
    };
    channelId?: ObjectId;
    messageId?: ObjectId;
    createdAt: Date;
}
