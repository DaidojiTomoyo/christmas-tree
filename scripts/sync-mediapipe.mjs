import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const pkgDir = join(root, "node_modules/@mediapipe/tasks-vision");
const destDir = join(root, "public/mediapipe/wasm");

const assets = [
  ["vision_bundle.js", "vision_bundle.js"],
  ["wasm/vision_wasm_internal.js", "vision_wasm_internal.js"],
  ["wasm/vision_wasm_internal.wasm", "vision_wasm_internal.wasm"],
];

mkdirSync(destDir, { recursive: true });
for (const [relSrc, destName] of assets) {
  const src = join(pkgDir, relSrc);
  const dest = join(destDir, destName);
  if (!existsSync(src)) {
    throw new Error(`Missing MediaPipe asset: ${src}`);
  }
  copyFileSync(src, dest);
}
