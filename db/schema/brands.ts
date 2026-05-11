import {
  pgTable,
  uuid,
  text,
  timestamp,
  integer,
  date,
  uniqueIndex,
  index,
  jsonb,
} from "drizzle-orm/pg-core";
import { folders } from "./folders";
import { users } from "./auth";

/**
 * Source-neutral brand record. `source` + `metaPageId` together uniquely
 * identify a brand from a single platform. Folder relation is many-to-one
 * for MVP simplicity; a join table can be added later without changing the
 * canonical model.
 */
export const brands = pgTable(
  "brands",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    source: text("source").notNull().default("adspy"),
    /** ID returned by the discovery source (AdSpy's user-style id). */
    metaPageId: text("meta_page_id").notNull(),
    /**
     * Canonical Meta Ad Library page ID — populated by ScrapeCreators
     * enrichment when `adLibrary.pageId` is present in the profile response.
     * `null` means the page has never been seen by the Ad Library.
     */
    metaAdLibraryPageId: text("meta_ad_library_page_id"),
    facebookPageUrl: text("facebook_page_url"),
    adLibraryUrl: text("ad_library_url"),
    pageName: text("page_name"),
    activeAdsCount: integer("active_ads_count"),
    pageCreationDate: date("page_creation_date"),
    similarwebDataManualText: text("similarweb_data_manual_text"),
    folderId: uuid("folder_id").references(() => folders.id, { onDelete: "set null" }),

    firstDiscoveredBySearchJobId: uuid("first_discovered_by_search_job_id"),
    firstDiscoveredAt: timestamp("first_discovered_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
    lastEnrichedAt: timestamp("last_enriched_at", { withTimezone: true }),

    rawSourceSnapshot: jsonb("raw_source_snapshot").$type<Record<string, unknown> | null>(),
    rawEnrichmentSnapshot: jsonb("raw_enrichment_snapshot").$type<Record<string, unknown> | null>(),

    createdByUserId: text("created_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("brands_source_page_uq").on(t.source, t.metaPageId),
    index("brands_meta_ad_library_idx").on(t.metaAdLibraryPageId),
    index("brands_folder_idx").on(t.folderId),
    index("brands_page_name_idx").on(t.pageName),
    index("brands_deleted_idx").on(t.deletedAt),
    index("brands_last_seen_idx").on(t.lastSeenAt),
  ],
);

export type Brand = typeof brands.$inferSelect;
export type NewBrand = typeof brands.$inferInsert;
