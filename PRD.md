# Media Proxy Service - Product Requirements Document

> [!IMPORTANT]
> Bu servis, Discord alternatifinin tüm medya dosyalarını (resimler, GIF'ler, videolar, ses dosyaları) yönetir: yükleme, işleme, optimize etme, proxy ve CDN entegrasyonu.

---

## 1. Servis Genel Bakış

### 1.1 Amaç
Tüm medya dosyalarının yüklenmesi, işlenmesi, optimize edilmesi ve sunulmasından sorumlu mikroservis. Performans ve güvenlik önceliklidir.

### 1.2 Teknik Stack
- **Runtime**: Bun.js (ultra-fast file I/O)
- **Framework**: Elysia.js v1.3+
- **Storage**: MinIO (S3-compatible) veya AWS S3
- **Image Processing**: Sharp (resize, compress, format conversion)
- **Video Processing**: FFmpeg (thumbnail generation, compression)
- **Cache**: Redis (processed file cache)
- **CDN**: CloudFlare R2 veya AWS CloudFront

### 1.3 Port ve Deployment
- **Port**: 3002
- **Internal URL**: `http://media-proxy:3002`
- **External URL**: `https://cdn.discord-alt.com`

---

## 2. Multi-Threading for Media Processing

Medya işleme CPU-intensive olduğu için Bun.js worker threads kullanılacak:

### 2.1 Worker Pool
```typescript
// src/workers/image-worker.ts
import { Worker } from 'bun'
import os from 'os'

class WorkerPool {
  private workers: Worker[] = []
  private queue: Array<{task: any, resolve: any, reject: any}> = []
  private activeWorkers = 0
  
  constructor(size: number = os.cpus().length) {
    for (let i = 0; i < size; i++) {
      const worker = new Worker('./processors/image-processor.ts')
      
      worker.onmessage = (event) => {
        this.activeWorkers--
        const { id, result, error } = event.data
        
        if (error) {
          // Handle error
        } else {
          // Process next in queue
          this.processNext()
        }
      }
      
      this.workers.push(worker)
    }
  }
  
  async process(task: any): Promise<any> {
    return new Promise((resolve, reject) => {
      this.queue.push({ task, resolve, reject })
      this.processNext()
    })
  }
  
  private processNext() {
    if (this.queue.length === 0) return
    if (this.activeWorkers >= this.workers.length) return
    
    const { task, resolve, reject } = this.queue.shift()!
    const worker = this.workers[this.activeWorkers]
    
    this.activeWorkers++
    worker.postMessage(task)
  }
}

export const workerPool = new WorkerPool()
```

### 2.2 Image Processor Worker
```typescript
// src/processors/image-processor.ts
import sharp from 'sharp'

self.onmessage = async (event) => {
  const { id, input, operations } = event.data
  
  try {
    let pipeline = sharp(input)
    
    // Apply operations
    for (const op of operations) {
      switch (op.type) {
        case 'resize':
          pipeline = pipeline.resize(op.width, op.height, {
            fit: 'inside',
            withoutEnlargement: true
          })
          break
          
        case 'format':
          pipeline = pipeline.toFormat(op.format, {
            quality: op.quality || 80
          })
          break
          
        case 'optimize':
          pipeline = pipeline.jpeg({ quality: 85, mozjpeg: true })
          break
      }
    }
    
    const result = await pipeline.toBuffer()
    
    self.postMessage({ id, result })
  } catch (error) {
    self.postMessage({ id, error: error.message })
  }
}
```

---

## 3. API Endpoints

### 3.1 File Upload

**POST /upload**
```typescript
Request (multipart/form-data):
{
  file: File,
  category: 'avatar' | 'banner' | 'attachment' | 'emoji',
  channelId?: string,
  messageId?: string
}

Headers:
Authorization: Bearer {accessToken}
Content-Type: multipart/form-data

Response (201):
{
  id: string,
  url: string, // CDN URL
  filename: string,
  size: number,
  contentType: string,
  width?: number, // For images
  height?: number,
  variants?: {
    thumbnail: string,
    small: string,
    medium: string,
    large: string
  }
}
```

**Implementation:**
```typescript
import { Elysia, t } from 'elysia'
import { workerPool } from './workers/image-worker'

app.post('/upload', async ({ body, set, jwt, headers }) => {
  const token = headers.authorization?.replace('Bearer ', '')
  const user = await jwt.verify(token)
  
  if (!user) {
    set.status = 401
    return { error: 'Unauthorized' }
  }
  
  const { file, category } = body
  
  // Validate file
  const validation = validateFile(file, category)
  if (!validation.valid) {
    set.status = 400
    return { error: validation.error }
  }
  
  // Generate unique ID
  const fileId = generateId()
  const originalBuffer = await file.arrayBuffer()
  
  // Process image (if image)
  let processed
  if (isImage(file.type)) {
    processed = await workerPool.process({
      id: fileId,
      input: Buffer.from(originalBuffer),
      operations: [
        { type: 'optimize' },
        { type: 'format', format: 'webp', quality: 85 }
      ]
    })
    
    // Generate variants
    const variants = await generateVariants(processed, fileId)
  }
  
  // Upload to S3/MinIO
  const s3Key = `${category}/${fileId}/${file.name}`
  await uploadToS3(s3Key, processed || originalBuffer, file.type)
  
  // Save metadata to database
  const metadata = {
    _id: new ObjectId(fileId),
    uploaderId: user.userId,
    filename: file.name,
    originalFilename: file.name,
    size: file.size,
    contentType: file.type,
    url: `${CDN_URL}/${s3Key}`,
    category,
    metadata: isImage(file.type) ? await getImageMetadata(processed) : undefined,
    createdAt: new Date()
  }
  
  await db.collection('files').insertOne(metadata)
  
  return {
    id: fileId,
    url: metadata.url,
    ...metadata
  }
}, {
  body: t.Object({
    file: t.File({
      maxSize: getMaxSize(body.category),
      type: getAllowedTypes(body.category)
    }),
    category: t.Union([
      t.Literal('avatar'),
      t.Literal('banner'),
      t.Literal('attachment'),
      t.Literal('emoji')
    ]),
    channelId: t.Optional(t.String()),
    messageId: t.Optional(t.String())
  })
})
```

### 3.2 File Retrieval

**GET /files/:fileId**
```typescript
Response (200):
Content-Type: {file content type}
Cache-Control: public, max-age=31536000
Body: {file binary data}

// Or redirect to CDN
Response (302):
Location: {CDN URL}
```

**GET /files/:fileId/thumbnail**
```typescript
Query params:
?width=300&height=300&format=webp

Response (200):
Content-Type: image/webp
Body: {processed image}
```

### 3.3 Proxy Endpoint

**GET /proxy**
```typescript
Query params:
?url={external_url}&width=500&height=500

Description:
External image proxy (for embeds, GIFs from Tenor/GIPHY)
Caches processed images

Response (200):
Content-Type: image/*
Body: {proxied and processed image}
```

**Implementation:**
```typescript
app.get('/proxy', async ({ query, set }) => {
  const { url, width, height } = query
  
  // Validate URL (whitelist domains)
  if (!isAllowedDomain(url)) {
    set.status = 403
    return { error: 'Domain not allowed' }
  }
  
  // Check cache
  const cacheKey = `proxy:${url}:${width}:${height}`
  const cached = await redis.get(cacheKey)
  
  if (cached) {
    set.headers['Content-Type'] = 'image/webp'
    set.headers['Cache-Control'] = 'public, max-age=86400'
    return Buffer.from(cached, 'base64')
  }
  
  // Fetch external image
  const response = await fetch(url)
  const buffer = Buffer.from(await response.arrayBuffer())
  
  // Process with worker
  const processed = await workerPool.process({
    input: buffer,
    operations: [
      { type: 'resize', width: parseInt(width), height: parseInt(height) },
      { type: 'format', format: 'webp', quality: 80 }
    ]
  })
  
  // Cache for 24 hours
  await redis.setex(cacheKey, 86400, processed.toString('base64'))
  
  set.headers['Content-Type'] = 'image/webp'
  set.headers['Cache-Control'] = 'public, max-age=86400'
  
  return processed
})
```

### 3.4 GIF Search Integration

**GET /gifs/search**
```typescript
Query params:
?q={search_term}&limit=20

Response (200):
{
  results: [
    {
      id: string,
      title: string,
      url: string,
      preview: string, // proxied thumbnail
      width: number,
      height: number,
      size: number
    }
  ]
}

Integration: Tenor API veya GIPHY API
```

**Implementation:**
```typescript
app.get('/gifs/search', async ({ query }) => {
  const { q, limit = 20 } = query
  
  // Cache search results
  const cacheKey = `gif:search:${q}:${limit}`
  const cached = await redis.get(cacheKey)
  
  if (cached) {
    return JSON.parse(cached)
  }
  
  // Fetch from Tenor API
  const response = await fetch(
    `https://tenor.googleapis.com/v2/search?q=${encodeURIComponent(q)}&key=${TENOR_API_KEY}&limit=${limit}`
  )
  
  const data = await response.json()
  
  // Proxy URLs through our service
  const results = data.results.map(gif => ({
    id: gif.id,
    title: gif.title,
    url: `/proxy?url=${encodeURIComponent(gif.media_formats.gif.url)}`,
    preview: `/proxy?url=${encodeURIComponent(gif.media_formats.tinygif.url)}`,
    width: gif.media_formats.gif.dims[0],
    height: gif.media_formats.gif.dims[1],
    size: gif.media_formats.gif.size
  }))
  
  // Cache for 1 hour
  await redis.setex(cacheKey, 3600, JSON.stringify({ results }))
  
  return { results }
})
```

---

## 4. File Validation

### 4.1 Validation Rules
```typescript
interface FileValidation {
  maxSize: number // bytes
  allowedTypes: string[] // MIME types
  allowedExtensions: string[]
}

const VALIDATION_RULES: Record<string, FileValidation> = {
  avatar: {
    maxSize: 5 * 1024 * 1024, // 5MB
    allowedTypes: ['image/jpeg', 'image/png', 'image/gif', 'image/webp'],
    allowedExtensions: ['.jpg', '.jpeg', '.png', '.gif', '.webp']
  },
  banner: {
    maxSize: 10 * 1024 * 1024, // 10MB
    allowedTypes: ['image/jpeg', 'image/png', 'image/gif', 'image/webp'],
    allowedExtensions: ['.jpg', '.jpeg', '.png', '.gif', '.webp']
  },
  attachment: {
    maxSize: 100 * 1024 * 1024, // 100MB (free tier)
    allowedTypes: [
      // Images
      'image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/svg+xml',
      // Videos
      'video/mp4', 'video/webm', 'video/quicktime',
      // Audio
      'audio/mpeg', 'audio/ogg', 'audio/wav',
      // Documents
      'application/pdf', 'text/plain',
      // Archives
      'application/zip', 'application/x-rar-compressed'
    ],
    allowedExtensions: ['.jpg', '.png', '.gif', '.mp4', '.webm', '.mp3', '.pdf', '.txt', '.zip']
  },
  emoji: {
    maxSize: 256 * 1024, // 256KB
    allowedTypes: ['image/png', 'image/gif'],
    allowedExtensions: ['.png', '.gif']
  }
}

function validateFile(file: File, category: string): { valid: boolean; error?: string } {
  const rules = VALIDATION_RULES[category]
  
  if (!rules) {
    return { valid: false, error: 'Invalid category' }
  }
  
  // Size check
  if (file.size > rules.maxSize) {
    return {
      valid: false,
      error: `File too large. Max size: ${rules.maxSize / 1024 / 1024}MB`
    }
  }
  
  // MIME type check
  if (!rules.allowedTypes.includes(file.type)) {
    return {
      valid: false,
      error: `Invalid file type. Allowed: ${rules.allowedTypes.join(', ')}`
    }
  }
  
  // Extension check
  const ext = '.' + file.name.split('.').pop()?.toLowerCase()
  if (!rules.allowedExtensions.includes(ext)) {
    return {
      valid: false,
      error: `Invalid file extension. Allowed: ${rules.allowedExtensions.join(', ')}`
    }
  }
  
  return { valid: true }
}
```

### 4.2 Magic Number Validation
```typescript
// Verify actual file type (prevent spoofing)
function verifyFileType(buffer: Buffer, declaredType: string): boolean {
  const magicNumbers = {
    'image/jpeg': [0xFF, 0xD8, 0xFF],
    'image/png': [0x89, 0x50, 0x4E, 0x47],
    'image/gif': [0x47, 0x49, 0x46],
    'image/webp': [0x52, 0x49, 0x46, 0x46],
    'video/mp4': [0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70],
    // ... more types
  }
  
  const magic = magicNumbers[declaredType]
  if (!magic) return true // Unknown type, skip check
  
  for (let i = 0; i < magic.length; i++) {
    if (buffer[i] !== magic[i]) return false
  }
  
  return true
}
```

---

## 5. Image Processing Pipeline

### 5.1 Variant Generation
```typescript
async function generateVariants(
  originalBuffer: Buffer,
  fileId: string
): Promise<Record<string, string>> {
  const variants = {
    thumbnail: { width: 150, height: 150 },
    small: { width: 400, height: 400 },
    medium: { width: 800, height: 800 },
    large: { width: 1920, height: 1920 }
  }
  
  const urls: Record<string, string> = {}
  
  for (const [name, size] of Object.entries(variants)) {
    const processed = await workerPool.process({
      input: originalBuffer,
      operations: [
        { type: 'resize', width: size.width, height: size.height },
        { type: 'format', format: 'webp', quality: 85 }
      ]
    })
    
    const s3Key = `processed/${fileId}/${name}.webp`
    await uploadToS3(s3Key, processed, 'image/webp')
    
    urls[name] = `${CDN_URL}/${s3Key}`
  }
  
  return urls
}
```

### 5.2 Metadata Extraction
```typescript
async function getImageMetadata(buffer: Buffer) {
  const metadata = await sharp(buffer).metadata()
  
  return {
    width: metadata.width,
    height: metadata.height,
    format: metadata.format,
    size: metadata.size,
    hasAlpha: metadata.hasAlpha,
    orientation: metadata.orientation
  }
}
```

---

## 6. Video Processing

### 6.1 Thumbnail Generation
```typescript
import ffmpeg from 'fluent-ffmpeg'

async function generateVideoThumbnail(
  input: Buffer,
  fileId: string
): Promise<string> {
  const tempInput = `/tmp/${fileId}_input`
  const tempOutput = `/tmp/${fileId}_thumb.jpg`
  
  // Write buffer to temp file
  await Bun.write(tempInput, input)
  
  return new Promise((resolve, reject) => {
    ffmpeg(tempInput)
      .screenshots({
        timestamps: ['00:00:01.000'],
        filename: `${fileId}_thumb.jpg`,
        folder: '/tmp',
        size: '640x360'
      })
      .on('end', async () => {
        // Read thumbnail
        const thumbnail = await Bun.file(tempOutput).arrayBuffer()
        
        // Upload to S3
        const s3Key = `thumbnails/${fileId}.jpg`
        await uploadToS3(s3Key, Buffer.from(thumbnail), 'image/jpeg')
        
        // Cleanup
        await Bun.write(tempInput, '')
        await Bun.write(tempOutput, '')
        
        resolve(`${CDN_URL}/${s3Key}`)
      })
      .on('error', reject)
  })
}
```

### 6.2 Video Compression (Optional)
```typescript
async function compressVideo(
  input: Buffer,
  fileId: string
): Promise<Buffer> {
  const tempInput = `/tmp/${fileId}_input.mp4`
  const tempOutput = `/tmp/${fileId}_output.mp4`
  
  await Bun.write(tempInput, input)
  
  return new Promise((resolve, reject) => {
    ffmpeg(tempInput)
      .videoCodec('libx264')
      .audioCodec('aac')
      .size('1280x?') // Maintain aspect ratio
      .videoBitrate('1000k')
      .audioBitrate('128k')
      .output(tempOutput)
      .on('end', async () => {
        const compressed = await Bun.file(tempOutput).arrayBuffer()
        resolve(Buffer.from(compressed))
      })
      .on('error', reject)
      .run()
  })
}
```

---

## 7. Storage Integration

### 7.1 MinIO/S3 Configuration
```typescript
// src/storage/s3.ts
import { S3Client, PutObjectCommand, GetObjectCommand } from '@aws-sdk/client-s3'

const s3Client = new S3Client({
  region: process.env.S3_REGION || 'us-east-1',
  endpoint: process.env.S3_ENDPOINT, // MinIO endpoint
  credentials: {
    accessKeyId: process.env.S3_ACCESS_KEY!,
    secretAccessKey: process.env.S3_SECRET_KEY!
  },
  forcePathStyle: true // Required for MinIO
})

export async function uploadToS3(
  key: string,
  body: Buffer,
  contentType: string
): Promise<void> {
  await s3Client.send(new PutObjectCommand({
    Bucket: process.env.S3_BUCKET!,
    Key: key,
    Body: body,
    ContentType: contentType,
    CacheControl: 'public, max-age=31536000' // 1 year
  }))
}

export async function getFromS3(key: string): Promise<Buffer> {
  const response = await s3Client.send(new GetObjectCommand({
    Bucket: process.env.S3_BUCKET!,
    Key: key
  }))
  
  const chunks: Uint8Array[] = []
  for await (const chunk of response.Body as any) {
    chunks.push(chunk)
  }
  
  return Buffer.concat(chunks)
}
```

---

## 8. Caching Strategy

### 8.1 Redis Cache
```typescript
// Cache processed images
const CACHE_TTL = {
  proxy: 86400, // 24 hours
  thumbnail: 604800, // 1 week
  processed: 2592000 // 30 days
}

async function getCachedImage(key: string): Promise<Buffer | null> {
  const cached = await redis.get(key)
  if (!cached) return null
  
  return Buffer.from(cached, 'base64')
}

async function cacheImage(key: string, buffer: Buffer, ttl: number): Promise<void> {
  await redis.setex(key, ttl, buffer.toString('base64'))
}
```

### 8.2 CDN Integration
```typescript
// CloudFlare R2 veya CloudFront
// S3-compatible, auto-caching at edge locations
// No egress fees with CloudFlare R2

const CDN_URL = process.env.CDN_URL || 'https://cdn.discord-alt.com'
```

---

## 9. Rate Limiting

```typescript
// Upload rate limits
const UPLOAD_LIMITS = {
  'upload:avatar': { windowMs: 60000, max: 5 }, // 5 per minute
  'upload:attachment': { windowMs: 60000, max: 20 }, // 20 per minute
  'proxy:request': { windowMs: 60000, max: 100 } // 100 per minute
}
```

---

## 10. Security

### 10.1 Virus Scanning (Optional)
```typescript
import clamav from 'clamav.js'

async function scanFile(buffer: Buffer): Promise<boolean> {
  const scanner = await clamav.createScanner(3310, 'clamav-server')
  const result = await scanner.scanBuffer(buffer)
  
  return result.isClean
}
```

### 10.2 Content Policy
- No NSFW content in avatars/banners (automated detection)
- Optional: Image moderation API (AWS Rekognition, Google Vision)

---

## 11. Database Schema

```typescript
// files collection
{
  _id: ObjectId,
  uploaderId: ObjectId,
  filename: string,
  originalFilename: string,
  size: number,
  contentType: string,
  url: string, // CDN URL
  category: 'avatar' | 'banner' | 'attachment' | 'emoji',
  metadata: {
    width?: number,
    height?: number,
    duration?: number, // for videos
    format?: string
  },
  variants?: {
    thumbnail: string,
    small: string,
    medium: string,
    large: string
  },
  channelId?: ObjectId,
  messageId?: ObjectId,
  createdAt: Date
}
// Indexes: {uploaderId: 1}, {messageId: 1}, {createdAt: -1}
```

---

## 12. Environment Variables

```env
PORT=3002
NODE_ENV=production

# S3/MinIO
S3_ENDPOINT=https://s3.example.com
S3_REGION=us-east-1
S3_ACCESS_KEY=your-access-key
S3_SECRET_KEY=your-secret-key
S3_BUCKET=discord-alt-media

# CDN
CDN_URL=https://cdn.discord-alt.com

# Redis
REDIS_URL=redis://redis:6379

# MongoDB
MONGODB_URI=mongodb://...

# External APIs
TENOR_API_KEY=your-tenor-key
GIPHY_API_KEY=your-giphy-key

# Processing
MAX_WORKERS=8
```

---

## 13. Performance Targets

- Upload processing: < 2s (images), < 5s (videos)
- Thumbnail generation: < 1s
- Proxy request: < 500ms (cached), < 2s (uncached)
- Throughput: 100 uploads/second (multi-threaded)
- Worker pool utilization: > 80%

---

## Özet

Media Proxy Service, tüm medya dosyalarını yüksek performanslı bir şekilde işler. Multi-threaded Bun.js worker pool ile paralel işleme, Sharp ile image optimization, FFmpeg ile video thumbnail generation, MinIO/S3 ile scalable storage, Redis caching ile hızlı servis sağlanır.
