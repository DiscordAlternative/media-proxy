# Media Proxy Service - Endpoints Documentation

Bu dosya, Media Proxy Service'in tüm endpoint'lerini, request/response formatlarını ve kullanım örneklerini içerir.

## Base URL
```
http://localhost:3002
```

---

## Upload Endpoints

### POST /upload
Dosya yükle (resim, video, ses, doküman).

**Headers:**
```
Authorization: Bearer <accessToken>
Content-Type: multipart/form-data
```

**Request (multipart/form-data):**
```
file: File (required)
category: 'avatar' | 'banner' | 'attachment' | 'emoji' (required)
channelId: string (optional)
messageId: string (optional)
```

**Variables:**
- `file`: Yüklenecek dosya
- `category`: Dosya kategorisi (avatar, banner, attachment, emoji)
- `channelId`: Kanal ID (opsiyonel, mesaj ekleri için)
- `messageId`: Mesaj ID (opsiyonel, mesaj ekleri için)

**Response (201):**
```json
{
  "id": "xR2kL9mP3nQ5tY7uW1zA",
  "url": "http://localhost:9000/discord-alt-media/avatar/xR2kL9mP3nQ5tY7uW1zA/test_image.jpg",
  "filename": "test_image.jpg",
  "size": 245678,
  "contentType": "image/webp",
  "width": 1920,
  "height": 1080,
  "variants": {
    "thumbnail": "http://localhost:9000/.../thumbnail.webp",
    "small": "http://localhost:9000/.../small.webp",
    "medium": "http://localhost:9000/.../medium.webp",
    "large": "http://localhost:9000/.../large.webp"
  }
}
```

**Returns:**
- `id`: Dosya ID
- `url`: CDN URL (ana dosya)
- `filename`: Dosya adı
- `size`: Dosya boyutu (bytes)
- `contentType`: MIME type
- `width`: Genişlik (sadece resimler için)
- `height`: Yükseklik (sadece resimler için)
- `variants`: Varyantlar (thumbnail, small, medium, large)

**File Size Limits:**
- Avatar: 5MB
- Banner: 10MB
- Attachment: 100MB
- Emoji: 256KB

**Allowed Types:**
- **avatar/banner**: JPEG, PNG, GIF, WebP
- **attachment**: JPEG, PNG, GIF, WebP, SVG, MP4, WebM, MOV, MP3, OGG, WAV, PDF, TXT, ZIP, RAR
- **emoji**: PNG, GIF

---

## File Retrieval Endpoints

### GET /files/:fileId
Dosyayı getir (CDN'e redirect).

**Example:**
```
GET /files/xR2kL9mP3nQ5tY7uW1zA
```

**Response (302):**
```
Location: http://localhost:9000/discord-alt-media/avatar/xR2kL9mP3nQ5tY7uW1zA/...
```

**Variables:**
- `fileId`: Dosya ID (required)

**Returns:**
- HTTP 302 redirect to CDN URL

---

### GET /files/:fileId/info
Dosya metadata getir.

**Example:**
```
GET /files/xR2kL9mP3nQ5tY7uW1zA/info
```

**Response (200):**
```json
{
  "id": "xR2kL9mP3nQ5tY7uW1zA",
  "filename": "test_image.jpg",
  "size": 245678,
  "contentType": "image/webp",
  "url": "http://localhost:9000/.../test_image.jpg",
  "metadata": {
    "width": 1920,
    "height": 1080,
    "format": "webp",
    "hasAlpha": false
  },
  "variants": {
    "thumbnail": "...",
    "small": "...",
    "medium": "...",
    "large": "..."
  },
  "createdAt": "2024-01-15T10:30:00.000Z"
}
```

**Variables:**
- `fileId`: Dosya ID (required)

**Returns:**
- `id`: Dosya ID
- `filename`: Dosya adı
- `size`: Boyut (bytes)
- `contentType`: MIME type
- `url`: CDN URL
- `metadata`: Dosya metadata (genişlik, yükseklik vb.)
- `variants`: Varyant URL'leri
- `createdAt`: Oluşturma tarihi

---

## Proxy Endpoints

### GET /proxy
External resmi proxy et ve optimize et.

**Query Parameters:**
- `url`: External resim URL (required)
- `width`: Hedef genişlik (optional)
- `height`: Hedef yükseklik (optional)

**Example:**
```
GET /proxy?url=https://media.tenor.com/example.gif&width=300&height=300
```

**Response (200):**
```
Content-Type: image/webp
Cache-Control: public, max-age=86400
Body: <optimized WebP image binary>
```

**Variables:**
- `url`: External image URL (required)
- `width`: Resize width (optional)
- `height`: Resize height (optional)

**Returns:**
- Optimized WebP image binary
- Cached for 24 hours

**Allowed Domains:**
- tenor.com
- media.tenor.com
- giphy.com
- media.giphy.com
- i.giphy.com
- githubusercontent.com
- discordapp.com
- cdn.discordapp.com

---

## GIF Search Endpoints

### GET /gifs/search
GIF ara (Tenor/GIPHY API).

**Query Parameters:**
- `q`: Arama terimi (required)
- `limit`: Sonuç sayısı (optional, default: 20)

**Example:**
```
GET /gifs/search?q=happy&limit=10
```

**Response (200):**
```json
{
  "results": [
    {
      "id": "12345",
      "title": "Happy Dance GIF",
      "url": "/proxy?url=https%3A%2F%2Fmedia.tenor.com%2F...",
      "preview": "/proxy?url=https%3A%2F%2Fmedia.tenor.com%2F...tiny.gif",
      "width": 498,
      "height": 280,
      "size": 1234567
    }
  ]
}
```

**Variables:**
- `q`: Search query (required)
- `limit`: Result limit (optional, default: 20, max: 50)

**Returns:**
- `results`: GIF listesi
  - `id`: GIF ID
  - `title`: GIF başlığı
  - `url`: Proxied GIF URL
  - `preview`: Proxied preview URL
  - `width`: Genişlik
  - `height`: Yükseklik
  - `size`: Boyut (bytes)

**Note:** Requires `TENOR_API_KEY` or `GIPHY_API_KEY` environment variable.

---

## Health Check

### GET /health
Servis durumu.

**Response (200):**
```json
{
  "status": "ok",
  "service": "media-proxy",
  "timestamp": "2024-01-15T10:30:00.000Z"
}
```

---

## Error Responses

### 400 Bad Request
```json
{
  "error": "Validation Error",
  "message": "File too large. Max size: 5.00MB"
}
```

### 401 Unauthorized
```json
{
  "error": "Unauthorized",
  "message": "Invalid or expired token"
}
```

### 403 Forbidden
```json
{
  "error": "Domain not allowed"
}
```

### 404 Not Found
```json
{
  "error": "File not found"
}
```

### 422 Validation Error
```json
{
  "error": "Validation Error",
  "message": "Invalid file type. Allowed: image/jpeg, image/png, ..."
}
```

### 500 Internal Server Error
```json
{
  "error": "Internal Server Error",
  "message": "An error occurred"
}
```

---

## Notes

- Tüm protected endpoint'ler `Authorization: Bearer <accessToken>` header gerektirir
- Images otomatik olarak WebP formatına dönüştürülür ve optimize edilir
- Variants otomatik olarak avatar, banner ve attachment'lar için oluşturulur
- Proxy endpoint external resimleri 24 saat cache'ler
- GIF search sonuçları 1 saat cache'lenir
- Magic number verification ile dosya tipi spoofing koruması var
- Rate limiting gelecekte eklenebilir

---

## Development Testing

Server'ı çalıştırma:
```bash
cd /Users/berke/Desktop/Projeler/DiscordAlternative/backend/media-proxy
bun install
bun run dev
```

Health check:
```bash
curl http://localhost:3002/health
```

Dosya yükleme testi (requires JWT token):
```bash
curl -X POST http://localhost:3002/upload \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -F "file=@test-image.jpg" \
  -F "category=attachment"
```

Proxy test:
```bash
curl "http://localhost:3002/proxy?url=https://via.placeholder.com/500&width=200"
```

GIF search test:
```bash
curl "http://localhost:3002/gifs/search?q=happy&limit=5"
```
