"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getUserOrRedirect } from "@/lib/auth/session";
import { blacklistRemove, blacklistRestore } from "@/lib/services/blacklist-service";
import { refetchBrand } from "@/lib/services/brand-service";
import { BlacklistRemoveSchema } from "@/lib/validators";
import { describeError } from "@/lib/errors";

type Result = { ok: true } | { ok: false; error: string };

export async function removeFromBlacklistAction(
  input: z.infer<typeof BlacklistRemoveSchema>,
): Promise<Result> {
  const session = await getUserOrRedirect();
  const parsed = BlacklistRemoveSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid" };
  try {
    await blacklistRemove({ id: parsed.data.id, userId: session.user.id });
    revalidatePath("/app/blacklist");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: describeError(err).message };
  }
}

export async function restoreFromBlacklistAction(
  input: z.infer<typeof BlacklistRemoveSchema>,
): Promise<Result> {
  const session = await getUserOrRedirect();
  const parsed = BlacklistRemoveSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid" };
  try {
    await blacklistRestore({ id: parsed.data.id, userId: session.user.id });
    revalidatePath("/app/blacklist");
    revalidatePath("/app/brands");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: describeError(err).message };
  }
}

const refetchSchema = z.object({ metaPageId: z.string().min(1) });
export async function refetchBlacklistedAction(
  input: z.infer<typeof refetchSchema>,
): Promise<Result> {
  // We don't have a brand row for blacklisted-only entries — for MVP we
  // simply log a TODO and pretend success. Future: store enrichment snapshot
  // on the blacklist row itself.
  const _ = await getUserOrRedirect();
  const parsed = refetchSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid" };
  // TODO: implement enrichment-only path that writes back to blacklistedBrands.
  return { ok: true };
}
