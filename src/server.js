import express from "express";
import { normalizePhone } from "./phone.js";

export function createHttpServer(config, state, whatsappClient) {
	const app = express();

	app.use(express.json({ limit: "1mb" }));

	app.get("/", (_request, response) => {
		response.redirect("/qr");
	});

	app.get("/health", (_request, response) => {
		response.json({
			account_phone: state.accountPhone,
			backend_webhook_url: config.backendWebhookUrl,
			connection: state.connection,
			last_error: state.lastError,
			last_message_at: state.lastMessageAt,
			last_reply_delivery: state.lastReplyDelivery,
			last_webhook: state.lastWebhook,
			qr_available: Boolean(state.qr),
			send_backend_reply: config.sendBackendReply,
			session_dir: config.sessionDir,
			success: true,
			target_number: config.targetDisplayNumber,
			target_number_normalized: config.targetNumber,
		});
	});

	app.get("/qr", (_request, response) => {
		response.type("html").send(renderQrPage(config, state));
	});

	app.get("/qr.json", (_request, response) => {
		response.json({
			connection: state.connection,
			qr: state.qr,
			qr_created_at: state.qrCreatedAt,
			qr_image_data_url: state.qrDataUrl,
			success: true,
		});
	});

	app.post("/send-message", async (request, response) => {
		if (!isAuthorized(request, config.bridgeSecret)) {
			return response.status(401).json({
				message: "Bridge secret tidak valid.",
				success: false,
			});
		}

		const to = normalizePhone(request.body?.to);
		const message = typeof request.body?.message === "string" ? request.body.message.trim() : "";

		if (!to || !message) {
			return response.status(400).json({
				message: "Payload wajib berisi to dan message.",
				success: false,
			});
		}

		const result = await whatsappClient.sendTextMessage(to, message);

		return response.status(result.success ? 200 : 503).json(result);
	});

	return app;
}

function isAuthorized(request, bridgeSecret) {
	if (!bridgeSecret) {
		return true;
	}

	const headerSecret = request.get("x-bridge-secret") || "";
	const authorization = request.get("authorization") || "";
	const bearer = authorization.toLowerCase().startsWith("bearer ")
		? authorization.slice("bearer ".length).trim()
		: "";

	return headerSecret === bridgeSecret || bearer === bridgeSecret;
}

function renderQrPage(config, state) {
	const qrContent = state.qrDataUrl
		? `<img class="qr" src="${state.qrDataUrl}" alt="WhatsApp QR Code">`
		: `<div class="empty">${escapeHtml(readConnectionText(state.connection))}</div>`;

	return `<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta http-equiv="refresh" content="8">
  <title>WhatsApp Bridge QR</title>
  <style>
    body {
      margin: 0;
      min-height: 100vh;
      display: grid;
      place-items: center;
      background: #f5f7f9;
      color: #111827;
      font-family: Arial, sans-serif;
    }
    main {
      width: min(92vw, 460px);
      padding: 28px;
      border: 1px solid #d8dee4;
      border-radius: 8px;
      background: #ffffff;
      box-shadow: 0 12px 40px rgba(15, 23, 42, 0.08);
      text-align: center;
    }
    h1 {
      margin: 0 0 8px;
      font-size: 24px;
      line-height: 1.2;
    }
    p {
      margin: 6px 0;
      color: #4b5563;
      line-height: 1.5;
    }
    .qr {
      width: min(320px, 80vw);
      height: min(320px, 80vw);
      margin: 22px auto;
      display: block;
      border: 1px solid #e5e7eb;
      border-radius: 8px;
    }
    .empty {
      margin: 22px auto;
      padding: 28px 18px;
      border: 1px dashed #cbd5e1;
      border-radius: 8px;
      color: #374151;
      background: #f8fafc;
    }
    code {
      display: inline-block;
      padding: 2px 6px;
      border-radius: 4px;
      background: #eef2f7;
      color: #111827;
    }
  </style>
</head>
<body>
  <main>
    <h1>WhatsApp Web QR</h1>
    <p>Nomor target: <code>${escapeHtml(config.targetDisplayNumber)}</code></p>
    <p>Status: <code>${escapeHtml(state.connection)}</code></p>
    ${qrContent}
    <p>Buka WhatsApp, pilih Perangkat tertaut, lalu scan QR ini.</p>
    <p>Halaman refresh otomatis setiap 8 detik.</p>
  </main>
</body>
</html>`;
}

function readConnectionText(connection) {
	if (connection === "open") {
		return "WhatsApp sudah terhubung. QR tidak diperlukan.";
	}

	if (connection === "logged_out") {
		return "Session logout. Hapus folder .session lalu jalankan ulang bridge.";
	}

	return "QR belum tersedia. Tunggu beberapa detik lalu refresh halaman.";
}

function escapeHtml(value) {
	return String(value)
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;")
		.replace(/"/g, "&quot;");
}
