# WhatsApp Web Bridge

Bridge ini menjalankan WhatsApp Web session terpisah dari Cloudflare Worker. Scan QR dengan nomor WhatsApp `083182305714`, lalu setiap pesan masuk akan dikirim ke REST API Worker:

```text
POST /api/v1/whatsapp/incoming
```

## Setup

```bash
cd Backend/d1-backend-ismarianto.web.app
npm run whatsapp:install
cp whatsapp-bridge/.env.example whatsapp-bridge/.env
npm run dev
```

Buka halaman QR lewat Worker:

```text
http://localhost:8787/qr
```

Scan QR dari aplikasi WhatsApp nomor `083182305714`.

## Konfigurasi

`.env` default:

```bash
BACKEND_WEBHOOK_URL=http://localhost:8787/api/v1/whatsapp/incoming
WHATSAPP_WEBHOOK_SECRET=
TARGET_WHATSAPP_NUMBER=083182305714
BRIDGE_PORT=3100
SESSION_DIR=.session
SEND_BACKEND_REPLY=true
ALLOW_GROUP_MESSAGES=false
BRIDGE_SECRET=
```

Kalau backend Worker memakai `WHATSAPP_WEBHOOK_SECRET`, isi nilai yang sama di bridge.

## Endpoint Bridge

Health:

```bash
curl http://localhost:8787/api/v1/whatsapp/bridge/health
```

QR:

```bash
open http://localhost:8787/qr
```

Kirim pesan manual lewat endpoint backend:

```bash
curl -X POST http://localhost:8787/api/v1/whatsapp/send-message \
  -H "content-type: application/json" \
  -d '{"to":"6281234567890","message":"Halo"}'
```

Jika `BRIDGE_SECRET` diisi:

```bash
curl -X POST http://localhost:8787/api/v1/whatsapp/send-message \
  -H "content-type: application/json" \
  -H "x-bridge-secret: secret-anda" \
  -d '{"to":"6281234567890","message":"Halo"}'
```

## Cara Kerja Auto Reply

1. Pesan masuk diterima oleh WhatsApp Web bridge.
2. Bridge POST payload ke `BACKEND_WEBHOOK_URL`.
3. Worker memproses automation dan mengembalikan `reply_payload`.
4. Jika `SEND_BACKEND_REPLY=true`, bridge mengirim `reply_payload.message` ke `reply_payload.to`.

Jika Worker juga dikonfigurasi dengan `WHATSAPP_BRIDGE_REPLY_URL` yang mengarah ke endpoint `/send-message`, bridge tidak akan mengirim ulang balasan dari response ketika Worker sudah melaporkan `bridge_delivery.status = sent`.

## Reset Session

Matikan bridge, hapus folder session, lalu jalankan ulang:

```bash
rm -rf whatsapp-bridge/.session
npm run dev:whatsapp
```

QR baru akan muncul.
