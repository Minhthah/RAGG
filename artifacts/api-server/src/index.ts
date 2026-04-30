import { createServer } from "node:http";
import app from "./app";
import { logger } from "./lib/logger";
import { createSocketServer } from "./lib/socket";
import { seedDefaultAdmin } from "./lib/seed";

const rawPort = process.env["PORT"];
if (!rawPort) {
  throw new Error(
    "PORT environment variable is required but was not provided.",
  );
}
const port = Number(rawPort);
if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

const httpServer = createServer(app);
createSocketServer(httpServer);

async function start(): Promise<void> {
  try {
    await seedDefaultAdmin();
  } catch (err) {
    logger.error({ err }, "seed failed");
  }

  httpServer.listen(port, () => {
    logger.info({ port }, "Server listening");
  });
}

start().catch((err) => {
  logger.error({ err }, "Startup failed");
  process.exit(1);
});
