import { config } from "./config.js";
import { createHttpServer } from "./server.js";
import { bridgeState } from "./state.js";
import { WhatsAppBridgeClient } from "./whatsapp-client.js";

const whatsappClient = new WhatsAppBridgeClient(config, bridgeState);
const app = createHttpServer(config, bridgeState, whatsappClient);

app.listen(config.bridgePort, config.bridgeHost, () => {
	console.log(`WhatsApp bridge berjalan di http://${config.bridgeHost}:${config.bridgePort}`);
	console.log(`Buka QR: http://${config.bridgeHost}:${config.bridgePort}/qr`);
	console.log(`Webhook backend: ${config.backendWebhookUrl}`);
});

await whatsappClient.start();

process.on("SIGINT", () => {
	console.log("Bridge dihentikan.");
	process.exit(0);
});

process.on("SIGTERM", () => {
	console.log("Bridge dihentikan.");
	process.exit(0);
});
