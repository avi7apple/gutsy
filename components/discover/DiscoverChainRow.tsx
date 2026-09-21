import { DiscoverChainCard } from "@/components/discover/DiscoverChainCard";
import type { DiscoverChainGuide } from "@/lib/discover-content";

interface DiscoverChainRowProps {
  chain: DiscoverChainGuide;
  onPress: (id: string) => void;
}

/** @deprecated Use DiscoverChainCard with layout="list" */
export function DiscoverChainRow({ chain, onPress }: DiscoverChainRowProps) {
  return <DiscoverChainCard chain={chain} onPress={onPress} layout="list" />;
}
