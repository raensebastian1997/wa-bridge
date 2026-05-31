export function normalizePhone(value) {
	if (!value || typeof value !== "string") {
		return null;
	}

	const withoutDomain = value.split("@")[0].split(":")[0];
	const digits = withoutDomain.replace(/\D/g, "");

	if (!digits) {
		return null;
	}

	if (digits.startsWith("0")) {
		return `62${digits.slice(1)}`;
	}

	if (digits.startsWith("8")) {
		return `62${digits}`;
	}

	return digits;
}

export function phoneFromJid(jid) {
	return normalizePhone(jid);
}
