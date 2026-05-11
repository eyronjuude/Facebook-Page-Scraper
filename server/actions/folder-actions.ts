"use server";
import { revalidatePath } from "next/cache";
import type { z } from "zod";
import { getUserOrRedirect } from "@/lib/auth/session";
import {
  createFolder as svcCreateFolder,
  renameFolder as svcRenameFolder,
  deleteFolder as svcDeleteFolder,
} from "@/lib/services/folder-service";
import { FolderCreateSchema, FolderRenameSchema, FolderDeleteSchema } from "@/lib/validators";
import { describeError } from "@/lib/errors";

type Result<T = unknown> = { ok: true; data?: T } | { ok: false; error: string };

export async function createFolderAction(
  input: z.infer<typeof FolderCreateSchema>,
): Promise<Result> {
  const session = await getUserOrRedirect();
  const parsed = FolderCreateSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid" };
  try {
    const folder = await svcCreateFolder({ ...parsed.data, userId: session.user.id });
    revalidatePath("/app/brands");
    return { ok: true, data: folder };
  } catch (err) {
    return { ok: false, error: describeError(err).message };
  }
}

export async function renameFolderAction(
  input: z.infer<typeof FolderRenameSchema>,
): Promise<Result> {
  const session = await getUserOrRedirect();
  const parsed = FolderRenameSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid" };
  try {
    await svcRenameFolder({ ...parsed.data, userId: session.user.id });
    revalidatePath("/app/brands");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: describeError(err).message };
  }
}

export async function deleteFolderAction(
  input: z.infer<typeof FolderDeleteSchema>,
): Promise<Result> {
  const session = await getUserOrRedirect();
  const parsed = FolderDeleteSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid" };
  try {
    await svcDeleteFolder({ ...parsed.data, userId: session.user.id });
    revalidatePath("/app/brands");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: describeError(err).message };
  }
}
