import { pgTable, uuid, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { users } from "./auth";

export const blacklistedBrands = pgTable(
  "blacklisted_brands",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    metaPageId: text("meta_page_id").notNull(),
    facebookPageUrl: text("facebook_page_url"),
    adLibraryUrl: text("ad_library_url"),
    pageName: text("page_name"),
    reason: text("reason"),
    originalBrandId: uuid("original_brand_id"),
    blacklistedAt: timestamp("blacklisted_at", { withTimezone: true }).notNull().defaultNow(),
    blacklistedByUserId: text("blacklisted_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    lastEnrichedAt: timestamp("last_enriched_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("blacklist_meta_page_uq").on(t.metaPageId)],
);

export type BlacklistedBrand = typeof blacklistedBrands.$inferSelect;
export type NewBlacklistedBrand = typeof blacklistedBrands.$inferInsert;
