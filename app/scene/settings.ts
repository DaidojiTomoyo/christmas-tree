export type Background = "city" | "living" | "villas" | "moon" | "aurora" | "sunset";
export const DEFAULT_BACKGROUND: Background = "city";
export type TreeForm = "fir" | "particles" | "aurora" | "frost" | "lantern";
export type SnowShape = "powder" | "crystal" | "feather";

export type SnowSettings = {
  density: number;
  speed: number;
  size: number;
  shape: SnowShape;
};

export const DEFAULT_SNOW: SnowSettings = { density: 40, speed: 1, size: 1, shape: "powder" };
