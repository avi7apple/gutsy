import {
  chainHasCuratedMenu,
  resolveDiscoverChainMenuItems,
  type DiscoverMenuItemPreview,
} from "@/lib/discover-menus";
import type { DiscoverChainGuide } from "@/lib/discover-chains";
import { getOnboardingProfile } from "@/lib/onboarding-storage";
import { swapProfileKey } from "@/lib/swap-cache-storage";
import { useQuery } from "@tanstack/react-query";

export function useDiscoverChainMenuQuery(
  chain: Pick<DiscoverChainGuide, "id"> | undefined,
) {
  // Menu scores are personalized via the onboarding profile (matching the scan
  // result page), so the answers are part of the cache key — the menu
  // is cached forever otherwise.
  const { data: profile } = useQuery({
    queryKey: ["onboardingProfileForScoring"],
    queryFn: () => getOnboardingProfile().catch(() => null),
    staleTime: 60_000,
  });

  return useQuery<DiscoverMenuItemPreview[]>({
    queryKey: ["discover-chain-menu", chain?.id, swapProfileKey(profile ?? null)],
    queryFn: () => resolveDiscoverChainMenuItems(chain!.id, profile ?? null),
    enabled: Boolean(chain && chainHasCuratedMenu(chain.id)) && profile !== undefined,
    staleTime: Infinity,
    gcTime: 1000 * 60 * 60 * 24 * 7,
    retry: false,
    refetchOnWindowFocus: false,
  });
}
