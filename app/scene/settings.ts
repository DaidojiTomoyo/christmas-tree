export type Background = "city" | "living" | "villas" | "moon" | "aurora" | "sunset";
export const DEFAULT_BACKGROUND: Background = "city";
export type TreeForm = "fir" | "particles" | "aurora" | "frost" | "lantern" | "galaxy";
export type LightPalette = "warm" | "rose" | "frost" | "festive";
export const DEFAULT_LIGHT_PALETTE: LightPalette = "warm";
export type LightPattern = "twinkle" | "cascade" | "sparkle" | "pulse";
export const DEFAULT_LIGHT_PATTERN: LightPattern = "twinkle";
export type SnowShape = "powder" | "crystal" | "feather";
export type FireworkPreset =
  | "auto"
  | "kamuro"
  | "crossette"
  | "saturn"
  | "heart"
  | "star"
  | "spiral"
  | "palm"
  | "peony"
  | "butterfly"
  | "willow";

export type SnowSettings = {
  density: number;
  speed: number;
  size: number;
  shape: SnowShape;
};

export type MagicSettings = {
  ribbon: boolean;
  astrolabe: boolean;
  photoWall: boolean;
  dispersed: boolean;
  fireworksShow: boolean;
  fireworkPreset: FireworkPreset;
  meteorShower: boolean;
  audioReactive: boolean;
  cinemaTour: boolean;
  aura: number; // 0..1 atmospheric glow intensity
};

export const DEFAULT_SNOW: SnowSettings = { density: 58, speed: 1, size: 1.08, shape: "powder" };
export const DEFAULT_MAGIC: MagicSettings = {
  ribbon: true,
  // Orbit rings read as UI overlays on the realistic fir; keep them opt-in.
  astrolabe: false,
  photoWall: false,
  dispersed: false,
  fireworksShow: false,
  fireworkPreset: "auto",
  meteorShower: false,
  audioReactive: true,
  cinemaTour: false,
  aura: 0.82,
};
