import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import { normalizePhone } from "./phone.js";

const bridgeRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

dotenv.config({ path: path.resolve(bridgeRoot, ".env") });

export const config = {
	allowGroupMessages: readBoolean(process.env.ALLOW_GROUP_MESSAGES, false),
	backendWebhookUrl: readString(
		process.env.BACKEND_WEBHOOK_URL,
		"http://localhost:8787/api/v1/whatsapp/incoming",
	),
	bridgeHost: readString(process.env.BRIDGE_HOST, "127.0.0.1"),
	bridgePort: readInteger(process.env.BRIDGE_PORT, 3100),
	bridgeSecret: readString(process.env.BRIDGE_SECRET || process.env.WHATSAPP_BRIDGE_SECRET, ""),
	logLevel: readString(process.env.LOG_LEVEL, "info"),
	sendBackendReply: readBoolean(process.env.SEND_BACKEND_REPLY, true),
	sessionDir: path.resolve(bridgeRoot, readString(process.env.SESSION_DIR, ".session")),
	targetDisplayNumber: readString(process.env.TARGET_WHATSAPP_NUMBER, "083182305714"),
	webhookSecret: readString(process.env.WHATSAPP_WEBHOOK_SECRET, ""),
};

config.targetNumber = normalizePhone(config.targetDisplayNumber);

function readString(value, fallback) {
	return typeof value === "string" && value.trim() ? value.trim() : fallback;
}

function readInteger(value, fallback) {
	const parsed = Number(value);

	return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

function readBoolean(value, fallback) {
	if (typeof value !== "string" || !value.trim()) {
		return fallback;
	}

	return ["1", "true", "yes", "y", "on"].includes(value.trim().toLowerCase());
}
