import { saveHaul } from "@/lib/haul/haul-store";
import type { Haul } from "@/lib/haul/types";
import { gotItems, tripToHaul } from "@/lib/trip/trip-logic";
import { endTrip, getActiveTrip } from "@/lib/trip/trip-store";

/**
 * Saves the open trip as a haul, then closes it. The haul is saved first, so a
 * failed save throws with the trip still open. Null when there's nothing to save.
 */
export async function finishTrip(): Promise<Haul | null> {
  const trip = await getActiveTrip();
  if (!trip || gotItems(trip).length === 0) return null;
  const haul = tripToHaul(trip);
  await saveHaul(haul);
  await endTrip("finished");
  return haul;
}
