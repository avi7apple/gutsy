import { useLocalSearchParams } from "expo-router";
import { ScanScreenContent } from "../scan-content";

export default function OnboardingScanScreen() {
  const { barcode, hookIngredient } = useLocalSearchParams<{
    barcode?: string;
    hookIngredient?: string;
  }>();
  return (
    <ScanScreenContent
      variant="onboarding"
      barcode={barcode}
      hookIngredient={hookIngredient}
    />
  );
}
