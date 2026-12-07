export type Background = "city" | "living" | "villas" | "moon" | "aurora" | "sunset";
export const DEFAULT_BACKGROUND: Background = "city";
export type TreeForm = "fir" | "particles" | "aurora" | "frost" | "lantern";
export type LightPalette = "warm" | "frost" | "festive";
export const DEFAULT_LIGHT_PALETTE: LightPalette = "warm";
export type SnowShape = "powder" | "crystal" | "feather";

export type SnowSettings = {
  density: number;
  speed: number;
  size: number;
  shape: SnowShape;
};

export const DEFAULT_SNOW: SnowSettings = { density: 54, speed: 1, size: 1.08, shape: "powder" };
