/**
 * Where a recall photo came from, as a short credit shown with it.
 *
 * FDA recall announcements are written by the recalling company and posted by
 * the FDA "as a public service"; their photos are not government-authored, so
 * we say whose they are and where we found them instead of implying otherwise.
 * Pure (no React Native) so it can be tested in Node.
 */

const FDA_PHOTO_HOST_PATH = /^https:\/\/www\.fda\.gov\/files\//i;

/** True when the photo was taken from an FDA-hosted recall announcement. */
export function isFdaAnnouncementPhoto(url: string | null | undefined): boolean {
  return !!url && FDA_PHOTO_HOST_PATH.test(url);
}

/** The credit line for a photo, or null when we don't show one for its source. */
export function recallPhotoCredit(url: string | null | undefined): string | null {
  if (isFdaAnnouncementPhoto(url)) return "Photo: company recall announcement, via FDA";
  return null;
}

export type RecallPhotoKind = "fda" | "photo" | "logo" | "representative";

/**
 * Which kind of picture a story shows — mirrors the order RecallStoryArt
 * draws in: a real photo, else the brand logo, else a generic photo of the
 * product type.
 */
export function recallPhotoKind(photoUrl: string | null | undefined, hasLogo: boolean): RecallPhotoKind {
  if (photoUrl) return isFdaAnnouncementPhoto(photoUrl) ? "fda" : "photo";
  return hasLogo ? "logo" : "representative";
}

/**
 * One- or two-word note for the small Home bubble (about 75pt wide), or null
 * when nothing needs saying. Generic photos are flagged so a stock cheese
 * photo is never mistaken for the recalled package at a glance.
 */
export function recallPhotoShortNote(kind: RecallPhotoKind): string | null {
  if (kind === "representative") return "Generic photo";
  return null;
}
