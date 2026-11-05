import {
  getBrandReportLogoSource,
  getBrandReportProductImageSource,
  hasBrandReportProductImage,
} from "@/lib/logo-assets";
import { prefetchProductImage } from "@/lib/off-image";
import { fetchOffImageByBarcode } from "@/lib/product-image-recovery";
import type { BrandReport, RecallDetails } from "@/lib/product-recalls";
import type { ImageSourcePropType } from "react-native";

export type RecallDetailRouteParams = {
  recallNumber: string;
  productName: string;
  brandName: string;
  productImageKey?: string;
  logoKey?: string;
  entityId?: string;
  details: string;
  /** The photo already shown for this recall (e.g. in a story), so the page opens with it. */
  photoUrl?: string;
};

/** Route params for `/recall-detail` from a brand report. */
export function buildRecallDetailRouteParams(
  report: BrandReport,
  options?: { entityId?: string; photoUrl?: string | null },
): RecallDetailRouteParams {
  return {
    recallNumber: report.recallNumber,
    productName: report.details.productDescription.slice(0, 80),
    brandName: report.displayName,
    ...(report.productImageKey ? { productImageKey: report.productImageKey } : {}),
    ...(report.logoKey ? { logoKey: report.logoKey } : {}),
    ...(options?.entityId ? { entityId: options.entityId } : {}),
    ...(options?.photoUrl ? { photoUrl: options.photoUrl } : {}),
    details: JSON.stringify(report.details),
  };
}

/** Pull likely UPC/EAN values from FDA lot code or product description text. */
export function extractBarcodesFromRecallText(...texts: Array<string | undefined>): string[] {
  const seen = new Set<string>();
  const out: string[] = [];

  for (const text of texts) {
    if (!text?.trim()) continue;
    // UPCs are often printed with spaces: "UPC 8 91551 00092 1".
    const spaced = (text.match(/\b\d(?:[\s-]?\d){10,13}\b/g) ?? []).filter((m) => /[\s-]/.test(m));
    const matches = [...(text.match(/\b\d{8,14}\b/g) ?? []), ...spaced];
    for (const match of matches) {
      const digits = match.replace(/\D/g, "");
      if (digits.length < 8 || seen.has(digits)) continue;
      seen.add(digits);
      out.push(digits);
    }
  }

  return out.slice(0, 4);
}

/** Curated bundled product photo shipped with the app (home CPG cards only). */
export function hasRecallBundledProductPhoto(report: {
  productImageKey?: string;
}): boolean {
  return !!(report.productImageKey && hasBrandReportProductImage(report.productImageKey));
}

/** Only bundled in-app product photos — never loose remote URLs. */
export function resolveRecallProductPhotoSource(input: {
  productImageKey?: string;
}): ImageSourcePropType | null {
  if (input.productImageKey && hasBrandReportProductImage(input.productImageKey)) {
    return getBrandReportProductImageSource(input.productImageKey);
  }

  return null;
}

export function resolveRecallProductImageSource(input: {
  productImageKey?: string;
  logoKey?: string;
  brandName?: string;
}): ImageSourcePropType | null {
  const productPhoto = resolveRecallProductPhotoSource(input);
  if (productPhoto) return productPhoto;

  const logoKey = input.logoKey ?? input.brandName;
  if (logoKey) {
    const logo = getBrandReportLogoSource(logoKey);
    if (logo) return logo;
  }

  return null;
}

/**
 * High-confidence recall product photo: OFF lookup by barcode extracted from FDA text only.
 * Name search is intentionally omitted — it often returns unrelated products.
 */
export async function lookupRecallProductImageUrl(
  details: Pick<RecallDetails, "codeInfo" | "productDescription">,
): Promise<string | undefined> {
  const candidates = extractBarcodesFromRecallText(
    details.codeInfo,
    details.productDescription,
  );

  for (const barcode of candidates) {
    const imageUrl = await fetchOffImageByBarcode(barcode);
    if (imageUrl) {
      prefetchProductImage(imageUrl);
      return imageUrl;
    }
  }

  return undefined;
}

/** Pass-through — remote recall images are not bulk-enriched (too many false matches). */
export async function enrichBrandReportsWithProductImages(
  reports: BrandReport[],
): Promise<BrandReport[]> {
  return reports;
}
