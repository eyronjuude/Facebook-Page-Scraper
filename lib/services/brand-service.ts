import "@/lib/server-only";
import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  ilike,
  isNotNull,
  isNull,
  lte,
  or,
  sql,
  type SQL,
} from "drizzle-orm";
import { db } from "@/lib/db";
import { brands, folders, type Brand } from "@/db/schema";
import { NotFoundError } from "@/lib/errors";
import { blacklistAdd, isBlacklisted } from "./blacklist-service";
import { writeAudit } from "./audit-service";
import { childLogger } from "@/lib/logger";
import { createScrapeCreatorsEnricher } from "@/lib/sources/scrapecreators/source";
import type { EnrichmentSource } from "@/lib/sources/types";
import { adLibraryUrl } from "@/lib/links";
import type { BrandEnrichment, DiscoveredBrand } from "@/lib/sources/types";

const log = childLogger({ module: "brand-service" });

export interface BrandFilters {
  folderId?: string | null; // null = unfiled, undefined = no filter
  minAge?: number;
  maxAge?: number;
  minActiveAds?: number;
  pageCreatedAfter?: string;
  pageCreatedBefore?: string;
  hasSimilarweb?: boolean;
  missingEnrichment?: boolean;
  source?: string;
  search?: string;
  discoveredAfter?: string;
  discoveredBefore?: string;
}

export interface BrandWithFolder extends Brand {
  folderName: string | null;
}

function whereForFilters(f: BrandFilters): SQL | undefined {
  const conds: SQL[] = [isNull(brands.deletedAt)];
  if (f.folderId === null) conds.push(isNull(brands.folderId));
  else if (typeof f.folderId === "string") conds.push(eq(brands.folderId, f.folderId));

  if (typeof f.minActiveAds === "number") conds.push(gte(brands.activeAdsCount, f.minActiveAds));

  if (typeof f.minAge === "number") {
    // age in days >= minAge  =>  pageCreationDate <= today - minAge
    conds.push(sql`${brands.pageCreationDate} <= (current_date - ${f.minAge}::int)`);
  }
  if (typeof f.maxAge === "number") {
    conds.push(sql`${brands.pageCreationDate} >= (current_date - ${f.maxAge}::int)`);
  }
  if (f.pageCreatedAfter) conds.push(gte(brands.pageCreationDate, f.pageCreatedAfter));
  if (f.pageCreatedBefore) conds.push(lte(brands.pageCreationDate, f.pageCreatedBefore));
  if (f.hasSimilarweb === true) conds.push(isNotNull(brands.similarwebDataManualText));
  if (f.hasSimilarweb === false) conds.push(isNull(brands.similarwebDataManualText));
  if (f.missingEnrichment) conds.push(isNull(brands.lastEnrichedAt));
  if (f.source) conds.push(eq(brands.source, f.source));
  if (f.discoveredAfter) conds.push(gte(brands.firstDiscoveredAt, new Date(f.discoveredAfter)));
  if (f.discoveredBefore) conds.push(lte(brands.firstDiscoveredAt, new Date(f.discoveredBefore)));
  if (f.search?.trim()) {
    const like = `%${f.search.trim()}%`;
    const term = or(
      ilike(brands.pageName, like),
      ilike(brands.facebookPageUrl, like),
      ilike(brands.metaPageId, like),
    );
    if (term) conds.push(term);
  }
  return conds.length === 1 ? conds[0] : and(...conds);
}

export interface ListBrandsResult {
  rows: BrandWithFolder[];
  total: number;
}

export async function listBrands(
  filters: BrandFilters,
  opts: { limit?: number; offset?: number } = {},
): Promise<ListBrandsResult> {
  const limit = Math.min(Math.max(opts.limit ?? 50, 1), 500);
  const offset = Math.max(opts.offset ?? 0, 0);
  const where = whereForFilters(filters);

  const [rows, totalRow] = await Promise.all([
    db
      .select({
        id: brands.id,
        source: brands.source,
        metaPageId: brands.metaPageId,
        facebookPageUrl: brands.facebookPageUrl,
        adLibraryUrl: brands.adLibraryUrl,
        pageName: brands.pageName,
        activeAdsCount: brands.activeAdsCount,
        pageCreationDate: brands.pageCreationDate,
        similarwebDataManualText: brands.similarwebDataManualText,
        folderId: brands.folderId,
        firstDiscoveredBySearchJobId: brands.firstDiscoveredBySearchJobId,
        firstDiscoveredAt: brands.firstDiscoveredAt,
        lastSeenAt: brands.lastSeenAt,
        lastEnrichedAt: brands.lastEnrichedAt,
        rawSourceSnapshot: brands.rawSourceSnapshot,
        rawEnrichmentSnapshot: brands.rawEnrichmentSnapshot,
        createdByUserId: brands.createdByUserId,
        createdAt: brands.createdAt,
        updatedAt: brands.updatedAt,
        deletedAt: brands.deletedAt,
        folderName: folders.name,
      })
      .from(brands)
      .leftJoin(folders, eq(brands.folderId, folders.id))
      .where(where)
      .orderBy(desc(brands.firstDiscoveredAt), asc(brands.pageName))
      .limit(limit)
      .offset(offset),
    db.select({ n: count() }).from(brands).where(where),
  ]);

  return { rows: rows as BrandWithFolder[], total: Number(totalRow[0]?.n ?? 0) };
}

export async function moveBrandToFolder(opts: {
  brandId: string;
  folderId: string | null;
  userId: string;
}) {
  const [row] = await db
    .update(brands)
    .set({ folderId: opts.folderId, updatedAt: sql`now()` })
    .where(and(eq(brands.id, opts.brandId), isNull(brands.deletedAt)))
    .returning();
  if (!row) throw new NotFoundError("Brand");
  await writeAudit({
    actorUserId: opts.userId,
    action: "brand.update",
    targetType: "brand",
    targetId: row.id,
    data: { folderId: opts.folderId },
  });
  return row;
}

export async function updateSimilarwebText(opts: {
  brandId: string;
  text: string | null;
  userId: string;
}) {
  const [row] = await db
    .update(brands)
    .set({ similarwebDataManualText: opts.text, updatedAt: sql`now()` })
    .where(and(eq(brands.id, opts.brandId), isNull(brands.deletedAt)))
    .returning();
  if (!row) throw new NotFoundError("Brand");
  await writeAudit({
    actorUserId: opts.userId,
    action: "brand.similarweb-edit",
    targetType: "brand",
    targetId: row.id,
  });
  return row;
}

export async function deleteBrand(opts: {
  brandId: string;
  alsoBlacklist?: boolean;
  reason?: string | null;
  userId: string;
}) {
  return db.transaction(async (tx) => {
    const [b] = await tx
      .select()
      .from(brands)
      .where(and(eq(brands.id, opts.brandId), isNull(brands.deletedAt)))
      .limit(1);
    if (!b) throw new NotFoundError("Brand");
    await tx
      .update(brands)
      .set({ deletedAt: sql`now()`, updatedAt: sql`now()` })
      .where(eq(brands.id, opts.brandId));
    await writeAudit({
      actorUserId: opts.userId,
      action: "brand.delete",
      targetType: "brand",
      targetId: b.id,
      data: { metaPageId: b.metaPageId, alsoBlacklist: !!opts.alsoBlacklist },
    });
    if (opts.alsoBlacklist) {
      await blacklistAdd({
        metaPageId: b.metaPageId,
        pageName: b.pageName,
        reason: opts.reason ?? null,
        originalBrandId: b.id,
        userId: opts.userId,
      });
    }
    return b;
  });
}

/**
 * Per-candidate result emitted by the SC-first pipeline. The caller (queue
 * handler) accumulates these for `brands_found_count` and event logs.
 */
export type CandidateOutcome =
  | { kind: "blacklisted"; metaPageId: string }
  | { kind: "enrichment-failed"; metaPageId: string; errorCode: string; message: string }
  | { kind: "written"; metaPageId: string; inserted: boolean; metaAdLibraryPageId: string | null };

export interface ProcessCandidateOpts {
  candidate: DiscoveredBrand;
  searchJobId: string;
  folderId?: string | null;
  userId: string | null;
  enricher?: EnrichmentSource;
}

/**
 * Verified-flow pipeline for a single candidate page ID:
 *
 *   1. Blacklist guard — if the AdSpy page ID is already on the blacklist,
 *      skip without contacting ScrapeCreators. Logged upstream.
 *   2. ScrapeCreators enrichment — the SOURCE OF TRUTH for brand details
 *      (canonical name, URL, page creation date, canonical Meta Ad Library
 *      id, active-ad count). Two-phase profile → adLibrary count.
 *   3. Upsert — brand row built FROM the enrichment result, falling back
 *      to the discovery source's lean `fallback*` fields only where SC
 *      came back empty.
 *
 * Cancellation is handled by the caller via abort checks between candidates.
 */
export async function processCandidatePageId(
  opts: ProcessCandidateOpts,
): Promise<CandidateOutcome> {
  const { candidate } = opts;
  const enricher = opts.enricher ?? createScrapeCreatorsEnricher();
  const trace = log.child({ metaPageId: candidate.metaPageId, source: candidate.source });

  trace.debug("processCandidatePageId: start");

  if (await isBlacklisted(candidate.metaPageId)) {
    trace.debug("processCandidatePageId: blacklisted; skipping");
    return { kind: "blacklisted", metaPageId: candidate.metaPageId };
  }

  let enrichment: BrandEnrichment;
  try {
    enrichment = await enricher.enrichByPageId(candidate.metaPageId);
    trace.debug(
      {
        hasName: !!enrichment.pageName,
        hasUrl: !!enrichment.facebookPageUrl,
        hasMetaAdLibraryId: !!enrichment.metaAdLibraryPageId,
        activeAdsCount: enrichment.activeAdsCount,
        pageCreationDate: enrichment.pageCreationDate,
      },
      "processCandidatePageId: enriched",
    );
  } catch (err) {
    const { describeError } = await import("@/lib/errors");
    const { code, message } = describeError(err);
    trace.warn(
      { err, code, message },
      "scrapecreators enrichment failed; falling back to lean discovery data",
    );
    try {
      await upsertFromFallback(candidate, opts);
      trace.debug("processCandidatePageId: fallback row written");
    } catch (upsertErr) {
      trace.error({ err: upsertErr }, "fallback upsert also failed");
      throw upsertErr;
    }
    return {
      kind: "enrichment-failed",
      metaPageId: candidate.metaPageId,
      errorCode: code,
      message,
    };
  }

  let written: { inserted: boolean };
  try {
    written = await upsertFromEnrichment(candidate, enrichment, opts);
    trace.debug({ inserted: written.inserted }, "processCandidatePageId: upserted");
  } catch (err) {
    trace.error({ err }, "upsertFromEnrichment failed");
    throw err;
  }
  return {
    kind: "written",
    metaPageId: candidate.metaPageId,
    inserted: written.inserted,
    metaAdLibraryPageId: enrichment.metaAdLibraryPageId ?? null,
  };
}

/**
 * Write a brand row using ScrapeCreators data as the source of truth. The
 * candidate's `fallback*` fields fill any gaps SC didn't surface (rare).
 */
async function upsertFromEnrichment(
  candidate: DiscoveredBrand,
  enrichment: BrandEnrichment,
  opts: ProcessCandidateOpts,
): Promise<{ inserted: boolean }> {
  const canonical = enrichment.metaAdLibraryPageId ?? null;
  const values = {
    source: candidate.source,
    metaPageId: candidate.metaPageId,
    metaAdLibraryPageId: canonical,
    pageName: enrichment.pageName ?? candidate.fallbackPageName ?? null,
    facebookPageUrl: enrichment.facebookPageUrl ?? candidate.fallbackFacebookPageUrl ?? null,
    adLibraryUrl: canonical ? adLibraryUrl(canonical) : null,
    activeAdsCount: enrichment.activeAdsCount ?? null,
    pageCreationDate: enrichment.pageCreationDate ?? null,
    folderId: opts.folderId ?? null,
    firstDiscoveredBySearchJobId: opts.searchJobId,
    rawSourceSnapshot: (candidate.raw ?? null) as Record<string, unknown> | null,
    rawEnrichmentSnapshot: (enrichment.raw ?? null) as Record<string, unknown> | null,
    lastEnrichedAt: sql`now()`,
    createdByUserId: opts.userId,
  };

  const [row] = await db
    .insert(brands)
    .values(values)
    .onConflictDoUpdate({
      target: [brands.source, brands.metaPageId],
      set: {
        lastSeenAt: sql`now()`,
        pageName: sql`coalesce(excluded.page_name, ${brands.pageName})`,
        facebookPageUrl: sql`coalesce(excluded.facebook_page_url, ${brands.facebookPageUrl})`,
        adLibraryUrl: sql`coalesce(excluded.ad_library_url, ${brands.adLibraryUrl})`,
        metaAdLibraryPageId: sql`coalesce(excluded.meta_ad_library_page_id, ${brands.metaAdLibraryPageId})`,
        activeAdsCount: sql`coalesce(excluded.active_ads_count, ${brands.activeAdsCount})`,
        pageCreationDate: sql`coalesce(excluded.page_creation_date, ${brands.pageCreationDate})`,
        rawEnrichmentSnapshot: sql`excluded.raw_enrichment_snapshot`,
        lastEnrichedAt: sql`now()`,
        deletedAt: sql`null`,
        updatedAt: sql`now()`,
      },
    })
    // `xmax::text` is the canonical Postgres trick for distinguishing an
    // INSERT from an UPDATE-on-conflict: newly inserted rows have xmax = '0'.
    // Robust against clock skew, timestamp precision, and concurrent
    // workers — none of which the previous heuristic was.
    .returning({ id: brands.id, xmax: sql<string>`xmax::text` });

  const inserted = row?.xmax === "0";
  return { inserted };
}

/**
 * Write a brand row from the lean discovery-source data only. Used when SC
 * enrichment fails so a partial row still appears in the Brands table and
 * the per-brand refetch action can retry SC later.
 */
async function upsertFromFallback(
  candidate: DiscoveredBrand,
  opts: ProcessCandidateOpts,
): Promise<void> {
  await db
    .insert(brands)
    .values({
      source: candidate.source,
      metaPageId: candidate.metaPageId,
      pageName: candidate.fallbackPageName ?? null,
      facebookPageUrl: candidate.fallbackFacebookPageUrl ?? null,
      folderId: opts.folderId ?? null,
      firstDiscoveredBySearchJobId: opts.searchJobId,
      rawSourceSnapshot: (candidate.raw ?? null) as Record<string, unknown> | null,
      createdByUserId: opts.userId,
    })
    .onConflictDoUpdate({
      target: [brands.source, brands.metaPageId],
      set: {
        lastSeenAt: sql`now()`,
        pageName: sql`coalesce(${brands.pageName}, excluded.page_name)`,
        facebookPageUrl: sql`coalesce(${brands.facebookPageUrl}, excluded.facebook_page_url)`,
        deletedAt: sql`null`,
        updatedAt: sql`now()`,
      },
    });
}

export async function refetchBrand(opts: { brandId: string; userId: string }) {
  const [b] = await db
    .select()
    .from(brands)
    .where(and(eq(brands.id, opts.brandId), isNull(brands.deletedAt)))
    .limit(1);
  if (!b) throw new NotFoundError("Brand");

  const enricher = createScrapeCreatorsEnricher();
  const enrichment = await enricher.enrichByPageId(b.metaPageId);

  const update = buildEnrichmentUpdate(b, enrichment);

  const [row] = await db
    .update(brands)
    .set({ ...update, lastEnrichedAt: sql`now()`, updatedAt: sql`now()` })
    .where(eq(brands.id, opts.brandId))
    .returning();

  await writeAudit({
    actorUserId: opts.userId,
    action: "brand.refetch",
    targetType: "brand",
    targetId: b.id,
    data: { metaPageId: b.metaPageId, metaAdLibraryPageId: enrichment.metaAdLibraryPageId ?? null },
  });
  return row;
}

/**
 * Compute the column updates for a ScrapeCreators enrichment result.
 * Preserves existing values when the enrichment didn't surface them, and
 * derives a canonical Ad Library URL once we know the Meta Ad Library id.
 */
export function buildEnrichmentUpdate(
  current: {
    adLibraryUrl: string | null;
    pageName: string | null;
    facebookPageUrl: string | null;
    pageCreationDate: string | null;
    metaAdLibraryPageId: string | null;
  },
  enrichment: BrandEnrichment,
): Partial<typeof brands.$inferInsert> {
  const canonical = enrichment.metaAdLibraryPageId ?? current.metaAdLibraryPageId ?? null;
  return {
    pageName: enrichment.pageName ?? current.pageName,
    facebookPageUrl: enrichment.facebookPageUrl ?? current.facebookPageUrl,
    pageCreationDate: enrichment.pageCreationDate ?? current.pageCreationDate,
    metaAdLibraryPageId: canonical,
    adLibraryUrl: canonical ? adLibraryUrl(canonical) : current.adLibraryUrl,
    activeAdsCount: enrichment.activeAdsCount ?? undefined,
    rawEnrichmentSnapshot: (enrichment.raw ?? null) as Record<string, unknown> | null,
  };
}
