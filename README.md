# Media Proxy Service

Discord Alternative - Media Proxy Microservice

## Features

- 📤 File upload (images, videos, audio, documents)
- 🖼️ Image processing (resize, optimization, WebP conversion)
- 🎬 Video thumbnail generation
- 🔄 External image proxy with caching
- 🎭 GIF search integration (Tenor/GIPHY)
- ⚡ Multi-threaded processing with worker pool
- 💾 S3/MinIO storage integration
- 🚀 Redis caching

## Tech Stack

- **Runtime**: Bun.js
- **Framework**: Elysia.js v1.3+
- **Storage**: MinIO/S3
- **Image Processing**: Sharp
- **Video Processing**: FFmpeg
- **Cache**: Redis
- **Database**: MongoDB

## Installation

```bash
bun install
```

## Configuration

Copy `.env.example` to `.env` and configure:

```env
PORT=3002
MONGODB_URI=mongodb://localhost:27017/discord-alt
REDIS_URL=redis://localhost:6379
S3_ENDPOINT=http://localhost:9000
S3_ACCESS_KEY=minioadmin
S3_SECRET_KEY=minioadmin
S3_BUCKET=discord-alt-media
```

## Running

Development:
```bash
bun run dev
```

Production:
```bash
bun run start
```

## API Documentation

See [media-proxy-endpoints.md](./media-proxy-endpoints.md) for detailed API documentation.

## Architecture

- Multi-threaded image processing using Bun worker threads
- Worker pool for CPU-intensive tasks
- Redis caching for processed images
- S3/MinIO for file storage
- Automatic variant generation (thumbnail, small, medium, large)
- External image proxy with domain whitelist

## License

MIT
