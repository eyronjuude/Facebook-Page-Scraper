import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/lib/config/env";
import { processQueueBounded } from "@/lib/queue/processor";
import { logger } from "@/lib/logger";

// Vercel cron hits this on its configured schedule. Authorize with a bearer
// secret so the route can also be triggered manually for debugging.
export const dynamic = "force-dynamic";
export const maxDuration = 60; // seconds, Vercel hobby limit-friendly

export async function POST(req: NextRequest) {
  return handle(req);
}

export async function GET(req: NextRequest) {
  return handle(req);
}

async function handle(req: NextRequest) {
  const auth = req.headers.get("authorization") ?? "";
  if (auth !== `Bearer ${env.CRON_SECRET}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  try {
    const result = await processQueueBounded();
    logger.info(result, "cron.process-queue done");
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    logger.error({ err }, "cron.process-queue failed");
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "unknown" },
      { status: 500 },
    );
  }
}
