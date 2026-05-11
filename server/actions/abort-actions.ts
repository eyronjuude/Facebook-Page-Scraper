"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getUserOrRedirect } from "@/lib/auth/session";
import { requestAbort } from "@/lib/services/search-service";
import { writeAudit } from "@/lib/services/audit-service";
import { describeError } from "@/lib/errors";

const AbortSchema = z.object({ id: z.string().uuid() });

type Result = { ok: true; alreadyTerminal?: boolean } | { ok: false; error: string };

/**
 * Request abort for a queued or running search job.
 *  - queued  → transitions straight to `aborted`, never runs.
 *  - running → stamps `abortRequestedAt`; the worker observes it between
 *              pipeline steps and stops gracefully, persisting partial
 *              progress.
 *  - terminal (completed/failed/aborted) → no-op, returns ok with
 *    `alreadyTerminal: true` so the UI can refresh without showing an error.
 */
export async function abortSearchJobAction(input: z.infer<typeof AbortSchema>): Promise<Result> {
  const session = await getUserOrRedirect();
  const parsed = AbortSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid input" };

  try {
    const res = await requestAbort({ id: parsed.data.id, userId: session.user.id });
    if (!res.ok) {
      revalidatePath("/app/queue");
      return { ok: true, alreadyTerminal: true };
    }
    await writeAudit({
      actorUserId: session.user.id,
      action: "search.submit",
      targetType: "search_job",
      targetId: parsed.data.id,
      data: { abortRequested: true, prevStatus: res.prevStatus },
    });
    revalidatePath("/app/queue");
    revalidatePath("/app/history");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: describeError(err).message };
  }
}
