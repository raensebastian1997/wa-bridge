export async function sendIncomingMessage(config, payload) {
	const headers = {
		"content-type": "application/json",
	};

	if (config.webhookSecret) {
		headers["x-webhook-secret"] = config.webhookSecret;
	}

	try {
		const response = await fetch(config.backendWebhookUrl, {
			body: JSON.stringify(payload),
			headers,
			method: "POST",
		});
		const data = await readJsonResponse(response);

		return {
			data,
			error: response.ok ? null : `Backend response ${response.status}`,
			ok: response.ok,
			status: response.status,
		};
	} catch (error) {
		return {
			data: null,
			error: error instanceof Error ? error.message : "Unknown backend request error",
			ok: false,
			status: 0,
		};
	}
}

export function readReplyPayload(webhookResult) {
	const replyPayload = webhookResult?.data?.reply_payload;

	if (!replyPayload || typeof replyPayload !== "object") {
		return null;
	}

	const to = typeof replyPayload.to === "string" ? replyPayload.to.trim() : "";
	const message = typeof replyPayload.message === "string" ? replyPayload.message.trim() : "";

	if (!to || !message) {
		return null;
	}

	return { message, to };
}

export function didBackendDeliverReply(webhookResult) {
	return webhookResult?.data?.bridge_delivery?.status === "sent";
}

async function readJsonResponse(response) {
	const text = await response.text();

	if (!text) {
		return null;
	}

	try {
		return JSON.parse(text);
	} catch {
		return {
			raw: text,
		};
	}
}
