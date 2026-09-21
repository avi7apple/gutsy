import { ImageSource } from "expo-image";

type WelcomeSlideBase = {
  id: string;
  phoneImage: ImageSource;
  /** Width / height of the phone asset */
  phoneAspect?: number;
};

export type WelcomeIntroSlideConfig = WelcomeSlideBase & {
  variant: "intro";
  title: string;
  socialProof: string;
};

export type WelcomeFeatureSlideConfig = WelcomeSlideBase & {
  variant: "feature";
  line1: string;
  line2Accent: string;
};

export type WelcomeSlideConfig = WelcomeIntroSlideConfig | WelcomeFeatureSlideConfig;

export const WELCOME_SLIDES: WelcomeSlideConfig[] = [
  {
    id: "welcome",
    variant: "intro",
    title: "Know what's in your food.",
    socialProof:
      "14,000+ additives decoded. Every scan, personalized to you.",
    phoneImage: require("@/assets/images/welcome/slide-1-phone.png"),
    phoneAspect: 340 / 735,
  },
  {
    id: "analysis",
    variant: "feature",
    line1: "Scan any product.",
    line2Accent: "Stop eating what's hurting you.",
    phoneImage: require("@/assets/images/welcome/slide-2-phone.png"),
    phoneAspect: 734 / 1456,
  },
  {
    id: "alternatives",
    variant: "feature",
    line1: "10,000+ products.",
    line2Accent: "Find your healthier swap.",
    phoneImage: require("@/assets/images/welcome/slide-3-phone.png"),
    phoneAspect: 735 / 1456,
  },
];
