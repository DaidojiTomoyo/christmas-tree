export type Background = "city" | "living" | "villas" | "moon" | "aurora" | "sunset";
export const DEFAULT_BACKGROUND: Background = "city";
export type TreeForm = "fir" | "particles" | "aurora" | "frost" | "lantern";
export type LightPalette = "warm" | "frost" | "festive";
export const DEFAULT_LIGHT_PALETTE: LightPalette = "warm";
export type LightPattern = "twinkle" | "cascade" | "sparkle" | "pulse";
export const DEFAULT_LIGHT_PATTERN: LightPattern = "twinkle";
export type SnowShape = "powder" | "crystal" | "feather";

export type SnowSettings = {
  density: number;
  speed: number;
  size: number;
  shape: SnowShape;
};

export type MagicSettings = {
  ribbon: boolean;
  fireworksShow: boolean;
  meteorShower: boolean;
  aura: number; // 0..1 atmospheric glow intensity
};

export const DEFAULT_SNOW: SnowSettings = { density: 58, speed: 1, size: 1.08, shape: "powder" };
export const DEFAULT_MAGIC: MagicSettings = {
  ribbon: true,
  fireworksShow: false,
  meteorShower: false,
  aura: 0.78,
};
