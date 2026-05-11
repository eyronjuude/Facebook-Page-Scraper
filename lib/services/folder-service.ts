import "@/lib/server-only";
import { and, asc, eq, isNull, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { folders, brands } from "@/db/schema";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { writeAudit } from "./audit-service";

export interface FolderWithCount {
  id: string;
  name: string;
  description: string | null;
  brandCount: number;
}

export async function listFolders(): Promise<FolderWithCount[]> {
  const rows = await db
    .select({
      id: folders.id,
      name: folders.name,
      description: folders.description,
      brandCount: sql<number>`count(${brands.id})::int`,
    })
    .from(folders)
    .leftJoin(brands, and(eq(brands.folderId, folders.id), isNull(brands.deletedAt)))
    .where(isNull(folders.deletedAt))
    .groupBy(folders.id)
    .orderBy(asc(folders.name));
  return rows;
}

export async function createFolder(opts: { name: string; description?: string; userId: string }) {
  const name = opts.name.trim();
  if (!name) throw new ValidationError("Folder name is required");
  const [row] = await db
    .insert(folders)
    .values({ name, description: opts.description ?? null, createdByUserId: opts.userId })
    .returning();
  if (!row) throw new Error("Failed to create folder");
  await writeAudit({
    actorUserId: opts.userId,
    action: "folder.create",
    targetType: "folder",
    targetId: row.id,
    data: { name },
  });
  return row;
}

export async function renameFolder(opts: { id: string; name: string; userId: string }) {
  const name = opts.name.trim();
  if (!name) throw new ValidationError("Folder name is required");
  const [row] = await db
    .update(folders)
    .set({ name, updatedAt: sql`now()` })
    .where(and(eq(folders.id, opts.id), isNull(folders.deletedAt)))
    .returning();
  if (!row) throw new NotFoundError("Folder");
  await writeAudit({
    actorUserId: opts.userId,
    action: "folder.rename",
    targetType: "folder",
    targetId: row.id,
    data: { name },
  });
  return row;
}

/**
 * Soft-delete a folder. By default brands inside become unfiled (folderId = null).
 * Destructive cascade is gated by `cascade=true` and still soft-deletes brands.
 */
export async function deleteFolder(opts: { id: string; cascade?: boolean; userId: string }) {
  return db.transaction(async (tx) => {
    const [folder] = await tx
      .select({ id: folders.id, name: folders.name })
      .from(folders)
      .where(and(eq(folders.id, opts.id), isNull(folders.deletedAt)))
      .limit(1);
    if (!folder) throw new NotFoundError("Folder");

    if (opts.cascade) {
      await tx
        .update(brands)
        .set({ deletedAt: sql`now()`, updatedAt: sql`now()` })
        .where(and(eq(brands.folderId, opts.id), isNull(brands.deletedAt)));
    } else {
      await tx
        .update(brands)
        .set({ folderId: null, updatedAt: sql`now()` })
        .where(and(eq(brands.folderId, opts.id), isNull(brands.deletedAt)));
    }
    await tx
      .update(folders)
      .set({ deletedAt: sql`now()`, updatedAt: sql`now()` })
      .where(eq(folders.id, opts.id));

    await writeAudit({
      actorUserId: opts.userId,
      action: "folder.delete",
      targetType: "folder",
      targetId: folder.id,
      data: { name: folder.name, cascade: !!opts.cascade },
    });
    return folder;
  });
}
