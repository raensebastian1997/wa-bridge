import { normalizePhone, phoneFromJid } from "./phone.js";

export function buildIncomingPayload(waMessage, config, accountPhone) {
	const remoteJid = waMessage.key?.remoteJid || "";
	const participantJid = waMessage.key?.participant || "";
	const senderJid = participantJid || remoteJid;
	const messageContent = extractMessageContent(waMessage.message);
	const body = messageContent.text || `[${messageContent.type || "message"}]`;

	return {
		account_phone: accountPhone || config.targetNumber,
		body,
		from: phoneFromJid(senderJid),
		fromMe: Boolean(waMessage.key?.fromMe),
		id: waMessage.key?.id || null,
		is_group: remoteJid.endsWith("@g.us"),
		key: waMessage.key || null,
		message: waMessage.message || null,
		provider: "baileys",
		remote_jid: remoteJid,
		reply_to_jid: remoteJid,
		sender_jid: senderJid,
		target_phone: accountPhone || config.targetNumber,
		timestamp: normalizeTimestamp(waMessage.messageTimestamp),
		to: accountPhone || config.targetNumber,
		type: messageContent.type,
	};
}

export function extractMessageContent(message) {
	const content = unwrapMessage(message);

	if (!content || typeof content !== "object") {
		return { text: "", type: "unknown" };
	}

	const type = readMessageType(content);
	const text =
		readString(content.conversation) ||
		readString(content.extendedTextMessage?.text) ||
		readString(content.imageMessage?.caption) ||
		readString(content.videoMessage?.caption) ||
		readString(content.documentMessage?.caption) ||
		readString(content.buttonsResponseMessage?.selectedDisplayText) ||
		readString(content.buttonsResponseMessage?.selectedButtonId) ||
		readString(content.listResponseMessage?.title) ||
		readString(content.listResponseMessage?.singleSelectReply?.selectedRowId) ||
		readString(content.templateButtonReplyMessage?.selectedDisplayText) ||
		readInteractiveResponse(content.interactiveResponseMessage) ||
		"";

	return {
		text,
		type,
	};
}

export function normalizeOutgoingTarget(value) {
	if (isWhatsAppJid(value)) {
		return value.trim();
	}

	const phone = normalizePhone(value);

	if (!phone) {
		return null;
	}

	return `${phone}@s.whatsapp.net`;
}

function isWhatsAppJid(value) {
	if (!value || typeof value !== "string") {
		return false;
	}

	return /@(s\.whatsapp\.net|lid|g\.us)$/i.test(value.trim());
}

function unwrapMessage(message) {
	if (!message || typeof message !== "object") {
		return null;
	}

	let content = message;

	for (const wrapperKey of [
		"ephemeralMessage",
		"viewOnceMessage",
		"viewOnceMessageV2",
		"documentWithCaptionMessage",
	]) {
		if (content?.[wrapperKey]?.message) {
			content = content[wrapperKey].message;
		}
	}

	return content;
}

function readMessageType(content) {
	const key = Object.keys(content).find((item) => item !== "messageContextInfo");

	if (!key) {
		return "unknown";
	}

	return key.replace(/Message$/, "").toLowerCase() || key;
}

function readInteractiveResponse(interactiveResponseMessage) {
	const paramsJson = interactiveResponseMessage?.nativeFlowResponseMessage?.paramsJson;

	if (!paramsJson || typeof paramsJson !== "string") {
		return "";
	}

	try {
		const params = JSON.parse(paramsJson);
		return readString(params?.id) || readString(params?.display_text) || readString(params?.text) || "";
	} catch {
		return "";
	}
}

function readString(value) {
	return typeof value === "string" && value.trim() ? value.trim() : "";
}

function normalizeTimestamp(value) {
	if (!value) {
		return Math.floor(Date.now() / 1000);
	}

	if (typeof value === "number") {
		return value;
	}

	if (typeof value === "bigint") {
		return Number(value);
	}

	if (typeof value === "object" && typeof value.toNumber === "function") {
		return value.toNumber();
	}

	const parsed = Number(value);

	return Number.isFinite(parsed) ? parsed : Math.floor(Date.now() / 1000);
}
