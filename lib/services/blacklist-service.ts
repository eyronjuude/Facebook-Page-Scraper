import "@/lib/server-only";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { blacklistedBrands, brands } from "@/db/schema";
import { NotFoundError } from "@/lib/errors";
import { adLibraryUrl, facebookPageUrl } from "@/lib/links";
import { writeAudit } from "./audit-service";

export async function listBlacklist() {
  return db.select().from(blacklistedBrands).orderBy(desc(blacklistedBrands.blacklistedAt));
}

export async function isBlacklisted(metaPageId: string): Promise<boolean> {
  const [row] = await db
    .select({ id: blacklistedBrands.id })
    .from(blacklistedBrands)
    .where(eq(blacklistedBrands.metaPageId, metaPageId))
    .limit(1);
  return !!row;
}

export async function filterOutBlacklisted(pageIds: string[]): Promise<{
  allowed: string[];
  skipped: string[];
}> {
  if (pageIds.length === 0) return { allowed: [], skipped: [] };
  const rows = await db
    .select({ metaPageId: blacklistedBrands.metaPageId })
    .from(blacklistedBrands)
    .where(inArray(blacklistedBrands.metaPageId, pageIds));
  const blocked = new Set(rows.map((r) => r.metaPageId));
  return {
    allowed: pageIds.filter((id) => !blocked.has(id)),
    skipped: pageIds.filter((id) => blocked.has(id)),
  };
}

export async function blacklistAdd(opts: {
  metaPageId: string;
  pageName?: string | null;
  reason?: string | null;
  originalBrandId?: string | null;
  userId: string;
}) {
  const [row] = await db
    .insert(blacklistedBrands)
    .values({
      metaPageId: opts.metaPageId,
      pageName: opts.pageName ?? null,
      facebookPageUrl: facebookPageUrl(opts.metaPageId),
      adLibraryUrl: adLibraryUrl(opts.metaPageId),
      reason: opts.reason ?? null,
      originalBrandId: opts.originalBrandId ?? null,
      blacklistedByUserId: opts.userId,
    })
    .onConflictDoUpdate({
      target: blacklistedBrands.metaPageId,
      set: {
        pageName: opts.pageName ?? null,
        reason: opts.reason ?? null,
        updatedAt: sql`now()`,
      },
    })
    .returning();
  if (!row) throw new Error("Failed to blacklist");
  await writeAudit({
    actorUserId: opts.userId,
    action: "blacklist.add",
    targetType: "blacklist",
    targetId: row.id,
    data: { metaPageId: opts.metaPageId, reason: opts.reason ?? null },
  });
  return row;
}

export async function blacklistRemove(opts: { id: string; userId: string }) {
  const [row] = await db
    .delete(blacklistedBrands)
    .where(eq(blacklistedBrands.id, opts.id))
    .returning();
  if (!row) throw new NotFoundError("Blacklist entry");
  await writeAudit({
    actorUserId: opts.userId,
    action: "blacklist.remove",
    targetType: "blacklist",
    targetId: row.id,
    data: { metaPageId: row.metaPageId },
  });
  return row;
}

/** Restore a blacklisted brand back into the brands table (folderId optional). */
export async function blacklistRestore(opts: {
  id: string;
  folderId?: string | null;
  userId: string;
}) {
  return db.transaction(async (tx) => {
    const [bl] = await tx
      .select()
      .from(blacklistedBrands)
      .where(eq(blacklistedBrands.id, opts.id))
      .limit(1);
    if (!bl) throw new NotFoundError("Blacklist entry");

    const [b] = await tx
      .insert(brands)
      .values({
        metaPageId: bl.metaPageId,
        source: "adspy",
        pageName: bl.pageName,
        facebookPageUrl: bl.facebookPageUrl,
        adLibraryUrl: bl.adLibraryUrl,
        folderId: opts.folderId ?? null,
        createdByUserId: opts.userId,
      })
      .onConflictDoUpdate({
        target: [brands.source, brands.metaPageId],
        set: { deletedAt: null, folderId: opts.folderId ?? null, updatedAt: sql`now()` },
      })
      .returning();
    await tx.delete(blacklistedBrands).where(eq(blacklistedBrands.id, opts.id));
    await writeAudit({
      actorUserId: opts.userId,
      action: "blacklist.remove",
      targetType: "blacklist",
      targetId: bl.id,
      data: { metaPageId: bl.metaPageId, restored: true },
    });
    return b;
  });
}
