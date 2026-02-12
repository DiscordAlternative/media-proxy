import { logger } from '../config/logger';

export type FileCategory = 'avatar' | 'banner' | 'attachment' | 'emoji';

interface FileValidation {
    maxSize: number; // bytes
    allowedTypes: string[]; // MIME types
    allowedExtensions: string[];
}

const VALIDATION_RULES: Record<FileCategory, FileValidation> = {
    avatar: {
        maxSize: parseInt(process.env.MAX_SIZE_AVATAR || '5242880'), // 5MB
        allowedTypes: ['image/jpeg', 'image/png', 'image/gif', 'image/webp'],
        allowedExtensions: ['.jpg', '.jpeg', '.png', '.gif', '.webp'],
    },
    banner: {
        maxSize: parseInt(process.env.MAX_SIZE_BANNER || '10485760'), // 10MB
        allowedTypes: ['image/jpeg', 'image/png', 'image/gif', 'image/webp'],
        allowedExtensions: ['.jpg', '.jpeg', '.png', '.gif', '.webp'],
    },
    attachment: {
        maxSize: parseInt(process.env.MAX_SIZE_ATTACHMENT || '104857600'), // 100MB
        allowedTypes: [
            // Images
            'image/jpeg',
            'image/png',
            'image/gif',
            'image/webp',
            'image/svg+xml',
            // Videos
            'video/mp4',
            'video/webm',
            'video/quicktime',
            // Audio
            'audio/mpeg',
            'audio/ogg',
            'audio/wav',
            // Documents
            'application/pdf',
            'text/plain',
            // Archives
            'application/zip',
            'application/x-rar-compressed',
        ],
        allowedExtensions: [
            '.jpg',
            '.jpeg',
            '.png',
            '.gif',
            '.webp',
            '.mp4',
            '.webm',
            '.mov',
            '.mp3',
            '.ogg',
            '.wav',
            '.pdf',
            '.txt',
            '.zip',
            '.rar',
        ],
    },
    emoji: {
        maxSize: parseInt(process.env.MAX_SIZE_EMOJI || '262144'), // 256KB
        allowedTypes: ['image/png', 'image/gif'],
        allowedExtensions: ['.png', '.gif'],
    },
};

export interface ValidationResult {
    valid: boolean;
    error?: string;
}

export function validateFile(file: File, category: FileCategory): ValidationResult {
    const rules = VALIDATION_RULES[category];

    if (!rules) {
        return { valid: false, error: 'Invalid category' };
    }

    // Size check
    if (file.size > rules.maxSize) {
        return {
            valid: false,
            error: `File too large. Max size: ${(rules.maxSize / 1024 / 1024).toFixed(2)}MB`,
        };
    }

    // MIME type check
    if (!rules.allowedTypes.includes(file.type)) {
        return {
            valid: false,
            error: `Invalid file type. Allowed: ${rules.allowedTypes.join(', ')}`,
        };
    }

    // Extension check
    const ext = '.' + file.name.split('.').pop()?.toLowerCase();
    if (!rules.allowedExtensions.includes(ext)) {
        return {
            valid: false,
            error: `Invalid file extension. Allowed: ${rules.allowedExtensions.join(', ')}`,
        };
    }

    return { valid: true };
}

// Magic number verification to prevent MIME type spoofing
export function verifyFileType(buffer: Buffer, declaredType: string): boolean {
    const magicNumbers: Record<string, number[]> = {
        'image/jpeg': [0xff, 0xd8, 0xff],
        'image/png': [0x89, 0x50, 0x4e, 0x47],
        'image/gif': [0x47, 0x49, 0x46],
        'image/webp': [0x52, 0x49, 0x46, 0x46],
        'video/mp4': [0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70],
        'video/webm': [0x1a, 0x45, 0xdf, 0xa3],
        'application/pdf': [0x25, 0x50, 0x44, 0x46],
        'application/zip': [0x50, 0x4b, 0x03, 0x04],
    };

    const magic = magicNumbers[declaredType];
    if (!magic) {
        logger.warn({ declaredType }, 'Unknown file type for magic number verification');
        return true; // Unknown type, skip check
    }

    for (let i = 0; i < magic.length; i++) {
        if (buffer[i] !== magic[i]) {
            logger.warn({ declaredType }, 'Magic number verification failed');
            return false;
        }
    }

    return true;
}

export function isImage(mimeType: string): boolean {
    return mimeType.startsWith('image/');
}

export function isVideo(mimeType: string): boolean {
    return mimeType.startsWith('video/');
}

export function getMaxSize(category: FileCategory): number {
    return VALIDATION_RULES[category].maxSize;
}

export function getAllowedTypes(category: FileCategory): string[] {
    return VALIDATION_RULES[category].allowedTypes;
}
