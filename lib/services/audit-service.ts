import "@/lib/server-only";
import { db } from "@/lib/db";
import { auditLog } from "@/db/schema";

export type AuditAction =
  | "folder.create"
  | "folder.rename"
  | "folder.delete"
  | "brand.create"
  | "brand.update"
  | "brand.delete"
  | "brand.refetch"
  | "brand.similarweb-edit"
  | "blacklist.add"
  | "blacklist.remove"
  | "search.submit";

export async function writeAudit(opts: {
  actorUserId: string | null;
  action: AuditAction;
  targetType: string;
  targetId?: string | null;
  data?: Record<string, unknown> | null;
}) {
  await db.insert(auditLog).values({
    actorUserId: opts.actorUserId,
    action: opts.action,
    targetType: opts.targetType,
    targetId: opts.targetId ?? null,
    data: opts.data ?? null,
  });
}
