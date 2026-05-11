"use server";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { getUserOrRedirect } from "@/lib/auth/session";
import { SearchSubmissionSchema } from "@/lib/validators";
import { createFolder } from "@/lib/services/folder-service";
import { createSearchJob } from "@/lib/services/search-service";
import { enqueueAdspySearch } from "@/lib/queue/boss";
import { processQueueBounded } from "@/lib/queue/processor";
import { logger } from "@/lib/logger";

export type SubmitSearchResult = { ok: true; searchJobId: string } | { ok: false; error: string };

/**
 * Stored shape — the canonical SourceSearchInput-ish snapshot the queue
 * handler reads back. Camel-case keys, ISO dates, AdSpy-ready filters. The
 * handler transforms this into the wire-format payload at request time.
 */
export interface StoredSearchPayload {
  siteType: "facebook" | "instagram";
  searchType: "texts" | "advertisers" | "urls" | "lp_urls" | "comments" | "page_text";
  language?: string | null;
  countries?: string[];
  mediaType?: "video" | "photo";
  /**
   * AdSpy `ages`. Tuple length is meaningful:
   *  - `[min]`       → "min and above"
   *  - `[min, max]`  → bounded range
   *  Omitted entirely when neither end is set.
   */
  ages?: [number] | [number, number];
  orderBy?: string;
  details: boolean;
  seenBetween?: [string, string]; // ISO YYYY-MM-DD inclusive
  createdBetween?: [string, string];
}

export async function submitSearch(input: unknown): Promise<SubmitSearchResult> {
  const session = await getUserOrRedirect();
  const parsed = SearchSubmissionSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }
  const v = parsed.data;

  let folderId = v.folderId ?? null;
  if (!folderId && v.newFolderName?.trim()) {
    const f = await createFolder({
      name: v.newFolderName.trim(),
      userId: session.user.id,
    });
    folderId = f.id;
  }

  const adspyPayload: StoredSearchPayload = {
    siteType: v.siteType,
    searchType: v.searchType,
    language: v.language ?? null,
    countries: v.countries.length ? v.countries : undefined,
    mediaType: v.mediaType,
    ages: buildAgesTuple(v.ageMin, v.ageMax),
    orderBy: v.orderBy,
    details: v.details,
    seenBetween: v.seenBetween,
    createdBetween: v.createdBetween,
  };

  try {
    const job = await createSearchJob({
      source: "adspy",
      keyword: v.keyword,
      language: v.language ?? null,
      folderId,
      adspyPayload: adspyPayload as unknown as Record<string, unknown>,
      pageCap: v.pageCap ?? null,
      notes: v.notes ?? null,
      userId: session.user.id,
    });
    await enqueueAdspySearch({ searchJobId: job.id });
    revalidatePath("/app/queue");
    revalidatePath("/app/history");

    // Auto-kickoff: if nothing else is running, this job will be picked up
    // immediately in the same serverless invocation. If another job IS
    // running, the handler's atomic claim will defer this one to the next
    // tick (no parallelism). See docs/queue.md.
    after(async () => {
      try {
        const r = await processQueueBounded();
        logger.info({ jobId: job.id, ...r }, "auto-kickoff after submit");
      } catch (err) {
        logger.error({ err, jobId: job.id }, "auto-kickoff failed");
      }
    });

    return { ok: true, searchJobId: job.id };
  } catch (err) {
    logger.error({ err }, "submitSearch failed");
    return { ok: false, error: "Failed to submit search." };
  }
}

/**
 * Map the form's optional `ageMin` / `ageMax` to AdSpy's `ages` tuple.
 *  - both set        → `[min, max]`
 *  - min only        → `[min]`        (AdSpy reads as "min and above")
 *  - neither         → omitted (returns `undefined`)
 *
 * Max-only is rejected upstream by the zod schema, so it never reaches
 * here. Defensive: if it somehow does, omit `ages` rather than synthesizing
 * a floor and silently changing the user's intent.
 */
function buildAgesTuple(
  min: number | undefined,
  max: number | undefined,
): [number] | [number, number] | undefined {
  if (min != null && max != null) return [min, max];
  if (min != null) return [min];
  return undefined;
}
