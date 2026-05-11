/**
 * Standalone worker for local dev / future dedicated-process deployment.
 * Calls the same bounded processor in a loop. Stops on SIGINT/SIGTERM.
 */
// Bun auto-loads .env, so no explicit dotenv import is needed.
import { processQueueBounded } from "@/lib/queue/processor";
import { logger } from "@/lib/logger";

let running = true;
process.on("SIGINT", () => (running = false));
process.on("SIGTERM", () => (running = false));

async function main() {
  while (running) {
    const r = await processQueueBounded();
    logger.info(r, "worker pass");
    if (r.processed === 0 && r.failed === 0) {
      await new Promise((res) => setTimeout(res, 5_000));
    }
  }
  logger.info("worker stopping");
}

main().catch((err) => {
   
  console.error(err);
  process.exit(1);
});
