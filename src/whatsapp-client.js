import makeWASocket, {
	DisconnectReason,
	fetchLatestBaileysVersion,
	useMultiFileAuthState,
} from "@whiskeysockets/baileys";
import fs from "node:fs/promises";
import Pino from "pino";
import QRCode from "qrcode";
import qrcodeTerminal from "qrcode-terminal";
import { didBackendDeliverReply, readReplyPayload, sendIncomingMessage } from "./backend-client.js";
import { buildIncomingPayload, extractMessageContent, normalizeOutgoingTarget } from "./message.js";
import { phoneFromJid } from "./phone.js";

export class WhatsAppBridgeClient {
	constructor(config, state) {
		this.config = config;
		this.state = state;
		this.socket = null;
		this.starting = false;
		this.reconnectTimer = null;
	}

	async start() {
		if (this.starting) {
			return;
		}

		this.starting = true;
		this.state.connection = "connecting";

		try {
			const { state: authState, saveCreds } = await useMultiFileAuthState(this.config.sessionDir);
			const { version } = await fetchLatestBaileysVersion();
			const logger = Pino({ level: this.config.logLevel });

			this.socket = makeWASocket({
				auth: authState,
				browser: ["WhatsApp Bridge", "Chrome", "1.0.0"],
				logger,
				markOnlineOnConnect: false,
				syncFullHistory: false,
				version,
			});

			this.socket.ev.on("creds.update", saveCreds);
			this.socket.ev.on("connection.update", (update) => {
				void this.handleConnectionUpdate(update);
			});
			this.socket.ev.on("messages.upsert", (event) => {
				void this.handleMessages(event);
			});
		} catch (error) {
			this.state.connection = "error";
			this.state.lastError = readErrorMessage(error);
			console.error("Gagal menjalankan WhatsApp bridge:", this.state.lastError);
			this.scheduleReconnect();
		} finally {
			this.starting = false;
		}
	}

	async sendTextMessage(to, message) {
		if (!this.socket || this.state.connection !== "open") {
			return {
				message: "WhatsApp bridge belum terhubung.",
				success: false,
			};
		}

		const jid = normalizeOutgoingTarget(to);

		if (!jid) {
			return {
				message: "Nomor tujuan tidak valid.",
				success: false,
			};
		}

		try {
			const result = await this.socket.sendMessage(jid, { text: message });

			return {
				message_id: result?.key?.id || null,
				success: true,
				to,
			};
		} catch (error) {
			return {
				error: readErrorMessage(error),
				message: "Gagal mengirim pesan WhatsApp.",
				success: false,
			};
		}
	}

	async handleConnectionUpdate(update) {
		if (update.qr) {
			await this.updateQr(update.qr);
		}

		if (update.connection === "open") {
			this.state.connection = "open";
			this.state.lastError = null;
			this.state.qr = null;
			this.state.qrCreatedAt = null;
			this.state.qrDataUrl = null;
			this.state.accountPhone = phoneFromJid(this.socket?.user?.id) || this.config.targetNumber;

			console.log(`WhatsApp terhubung sebagai ${this.state.accountPhone || "unknown"}.`);
			this.warnIfDifferentAccount();
		}

		if (update.connection === "close") {
			const statusCode = update.lastDisconnect?.error?.output?.statusCode;
			const loggedOut = statusCode === DisconnectReason.loggedOut;

			this.state.connection = loggedOut ? "logged_out" : "closed";
			this.state.lastError = readErrorMessage(update.lastDisconnect?.error);
			this.state.qr = null;
			this.state.qrCreatedAt = null;
			this.state.qrDataUrl = null;

			if (loggedOut) {
				console.error("WhatsApp session logout. Session lokal direset agar QR baru bisa dibuat.");
				await this.resetLocalSession();
				this.scheduleReconnect();
				return;
			}

			this.scheduleReconnect();
		}
	}

	async handleMessages(event) {
		if (event.type && event.type !== "notify") {
			return;
		}

		for (const message of event.messages || []) {
			await this.handleMessage(message);
		}
	}

	async handleMessage(message) {
		if (!message?.message || message.key?.fromMe) {
			return;
		}

		const remoteJid = message.key?.remoteJid || "";

		if (!remoteJid || remoteJid === "status@broadcast") {
			return;
		}

		if (remoteJid.endsWith("@g.us") && !this.config.allowGroupMessages) {
			return;
		}

		const accountPhone = this.state.accountPhone || phoneFromJid(this.socket?.user?.id) || this.config.targetNumber;
		const payload = buildIncomingPayload(message, this.config, accountPhone);
		const webhookResult = await sendIncomingMessage(this.config, payload);

		this.state.lastMessageAt = new Date().toISOString();
		this.state.lastWebhook = {
			error: webhookResult.error,
			ok: webhookResult.ok,
			status: webhookResult.status,
			time: new Date().toISOString(),
		};

		if (!webhookResult.ok) {
			console.error("Webhook backend gagal:", webhookResult.error);
			return;
		}

		if (didBackendDeliverReply(webhookResult)) {
			this.state.lastReplyDelivery = {
				status: "sent_by_backend_bridge_url",
				time: new Date().toISOString(),
			};
			return;
		}

		const replyPayload = readReplyPayload(webhookResult);

		if (this.config.sendBackendReply && replyPayload) {
			const replyTarget = payload.reply_to_jid || replyPayload.to;
			const sendResult = await this.sendTextMessage(replyTarget, replyPayload.message);
			this.state.lastReplyDelivery = {
				error: sendResult.error || null,
				message: sendResult.message || null,
				status: sendResult.success ? "sent" : "failed",
				target_jid: replyTarget,
				time: new Date().toISOString(),
				to: replyPayload.to,
			};

			if (!sendResult.success) {
				console.error("Gagal mengirim auto reply:", sendResult.error || sendResult.message);
			} else {
				console.log(`Auto reply terkirim ke ${replyTarget}.`);
			}
		} else {
			this.state.lastReplyDelivery = {
				status: this.config.sendBackendReply ? "no_reply_payload" : "disabled",
				time: new Date().toISOString(),
			};
		}
	}

	async updateQr(qr) {
		this.state.connection = "qr";
		this.state.qr = qr;
		this.state.qrCreatedAt = new Date().toISOString();
		this.state.qrDataUrl = await QRCode.toDataURL(qr, {
			margin: 1,
			width: 320,
		});

		console.log("Scan QR WhatsApp Web berikut:");
		qrcodeTerminal.generate(qr, { small: true });
	}

	scheduleReconnect() {
		if (this.reconnectTimer) {
			return;
		}

		this.reconnectTimer = setTimeout(() => {
			this.reconnectTimer = null;
			void this.start();
		}, 5000);
	}

	warnIfDifferentAccount() {
		if (!this.state.accountPhone || this.state.accountPhone === this.config.targetNumber) {
			return;
		}

		console.warn(
			`Nomor session ${this.state.accountPhone} berbeda dari target ${this.config.targetNumber}. Backend bisa mengabaikan pesan ini.`,
		);
	}

	async resetLocalSession() {
		try {
			await fs.rm(this.config.sessionDir, {
				force: true,
				recursive: true,
			});
		} catch (error) {
			this.state.lastError = readErrorMessage(error);
			console.error("Gagal reset session lokal:", this.state.lastError);
		}
	}
}

function readErrorMessage(error) {
	if (!error) {
		return null;
	}

	if (error instanceof Error) {
		return error.message;
	}

	return String(error);
}
