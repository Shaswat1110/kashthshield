import { colToLon, rowToLat } from "../check/grid";
import type { CellImage } from "../check/measure";

export const CELL_COLOURS = {
  forest: "#1f7a4d",
  later: "#e8871e",
  both: "#c21f39",
  older: "#6b5b95",
} as const;

const RGBA = [null, CELL_COLOURS.forest, CELL_COLOURS.later, CELL_COLOURS.both, CELL_COLOURS.older].map((hex) =>
  hex ? [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) : null,
);

type Corner = [number, number];

/** Turns the exact cells used in a farm check into a picture that sits on the map. */
export function cellPicture(image: CellImage): { url: string; coordinates: [Corner, Corner, Corner, Corner] } {
  const scale = 6; // keeps the squares crisp when the map is zoomed in
  const canvas = document.createElement("canvas");
  canvas.width = image.width * scale;
  canvas.height = image.height * scale;
  const context = canvas.getContext("2d")!;
  image.kinds.forEach((kind, i) => {
    const colour = RGBA[kind];
    if (!colour) return;
    context.fillStyle = `rgba(${colour.join(",")},${kind === 1 ? 0.45 : 0.7})`;
    const x = (i % image.width) * scale;
    const y = Math.floor(i / image.width) * scale;
    context.fillRect(x, y, scale, scale);
  });
  const [w, n] = [colToLon(image.col), rowToLat(image.row)];
  const [e, s] = [colToLon(image.col + image.width), rowToLat(image.row + image.height)];
  return { url: canvas.toDataURL(), coordinates: [[w, n], [e, n], [e, s], [w, s]] };
}
