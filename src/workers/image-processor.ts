import sharp from 'sharp';

interface ProcessTask {
    id: string;
    input: Buffer;
    operations: Operation[];
}

interface Operation {
    type: 'resize' | 'format' | 'optimize';
    width?: number;
    height?: number;
    format?: 'webp' | 'jpeg' | 'png';
    quality?: number;
}

// Worker message handler
self.onmessage = async (event: MessageEvent\u003cProcessTask\u003e) => {
    const { id, input, operations } = event.data;

    try {
        let pipeline = sharp(input);

        // Apply operations sequentially
        for (const op of operations) {
            switch (op.type) {
                case 'resize':
                    pipeline = pipeline.resize(op.width, op.height, {
                        fit: 'inside',
                        withoutEnlargement: true,
                    });
                    break;

                case 'format':
                    pipeline = pipeline.toFormat(op.format || 'webp', {
                        quality: op.quality || 85,
                    });
                    break;

                case 'optimize':
                    pipeline = pipeline.jpeg({ quality: 85, mozjpeg: true });
                    break;
            }
        }

        const result = await pipeline.toBuffer();

        self.postMessage({ id, result });
    } catch (error: any) {
        self.postMessage({ id, error: error.message });
    }
};
