import { listBrands } from "@/lib/services/brand-service";
import { listFolders } from "@/lib/services/folder-service";
import { BrandsView } from "@/components/views/brands-view";
import type { BrandFilters } from "@/lib/services/brand-service";

export const metadata = { title: "Brands · Brand Discovery" };
export const dynamic = "force-dynamic";

interface SearchParams {
  folder?: string;
  search?: string;
  minAge?: string;
  maxAge?: string;
  minAds?: string;
  hasSimilarweb?: string;
  missingEnrichment?: string;
}

export default async function BrandsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const sp = await searchParams;
  const filters: BrandFilters = {
    folderId: sp.folder === "unfiled" ? null : sp.folder,
    minAge: sp.minAge ? Number(sp.minAge) : undefined,
    maxAge: sp.maxAge ? Number(sp.maxAge) : undefined,
    minActiveAds: sp.minAds ? Number(sp.minAds) : undefined,
    hasSimilarweb:
      sp.hasSimilarweb === "true" ? true : sp.hasSimilarweb === "false" ? false : undefined,
    missingEnrichment: sp.missingEnrichment === "true",
    search: sp.search,
  };

  const [{ rows, total }, folders] = await Promise.all([
    listBrands(filters, { limit: 200 }),
    listFolders(),
  ]);

  return (
    <BrandsView brands={rows} total={total} folders={folders} activeFolderId={sp.folder ?? null} />
  );
}
