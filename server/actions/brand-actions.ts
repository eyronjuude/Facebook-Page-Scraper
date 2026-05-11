"use server";
import { revalidatePath } from "next/cache";
import type { z } from "zod";
import { getUserOrRedirect } from "@/lib/auth/session";
import {
  moveBrandToFolder,
  updateSimilarwebText,
  deleteBrand,
  refetchBrand,
} from "@/lib/services/brand-service";
import {
  BrandDeleteSchema,
  BrandMoveSchema,
  BrandRefetchSchema,
  BrandUpdateSimilarwebSchema,
} from "@/lib/validators";
import { describeError } from "@/lib/errors";

type Result<T = unknown> = { ok: true; data?: T } | { ok: false; error: string };

export async function moveBrandAction(input: z.infer<typeof BrandMoveSchema>): Promise<Result> {
  const session = await getUserOrRedirect();
  const parsed = BrandMoveSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid" };
  try {
    await moveBrandToFolder({ ...parsed.data, userId: session.user.id });
    revalidatePath("/app/brands");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: describeError(err).message };
  }
}

export async function updateSimilarwebAction(
  input: z.infer<typeof BrandUpdateSimilarwebSchema>,
): Promise<Result> {
  const session = await getUserOrRedirect();
  const parsed = BrandUpdateSimilarwebSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid" };
  try {
    await updateSimilarwebText({ ...parsed.data, userId: session.user.id });
    revalidatePath("/app/brands");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: describeError(err).message };
  }
}

export async function deleteBrandAction(input: z.infer<typeof BrandDeleteSchema>): Promise<Result> {
  const session = await getUserOrRedirect();
  const parsed = BrandDeleteSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid" };
  try {
    await deleteBrand({ ...parsed.data, userId: session.user.id });
    revalidatePath("/app/brands");
    revalidatePath("/app/blacklist");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: describeError(err).message };
  }
}

export async function refetchBrandAction(
  input: z.infer<typeof BrandRefetchSchema>,
): Promise<Result> {
  const session = await getUserOrRedirect();
  const parsed = BrandRefetchSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid" };
  try {
    await refetchBrand({ ...parsed.data, userId: session.user.id });
    revalidatePath("/app/brands");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: describeError(err).message };
  }
}
