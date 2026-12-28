import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { checkFarm, squareAround } from "../src/check/checkFarm";
import { mapsFromBuffers } from "../src/check/maps";

/*
 * Compares the two satellite maps with labels made from dated pictures (data/labels.csv).
 * The rules below were fixed before the first run:
 * - each spot is a 1 ha square
 * - the map calls a spot forest when forest covers at least half of it, because a label names the main land use
 * - the map shows later loss when it covers at least 0.05 ha (the app itself is stricter: any recorded loss needs a review)
 * - "mixed" and "unsure" labels are listed but not scored
 */
const FOREST_SHARE = 0.5;
const LOSS_HA = 0.05;

const file = (path: string) => {
  const b = readFileSync(new URL(path, import.meta.url));
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
};

/** Reads a CSV line, including "quoted, text". */
const cells = (line: string) => [...line.matchAll(/("(?:[^"]|"")*"|[^,]*)(?:,|$)/g)].map((m) => m[1].replace(/^"|"$/g, "").replace(/""/g, '"'));

it("writes the agreement results that are in docs/results.md", async () => {
  const [head, ...lines] = readFileSync(new URL("../data/labels.csv", import.meta.url), "utf8").replace(/^\uFEFF/, "").trim().split(/\r?\n/);
  const names = cells(head);
  const spots = lines.map((l) => Object.fromEntries(cells(l).map((v, i) => [names[i], v])) as Record<string, string>);
  const maps = await mapsFromBuffers(file("../public/rasters/forest_gfc2020_v4.tif"), file("../public/rasters/loss_hansen_v1_13.tif"));

  const rows: Record<string, any>[] = [];
  for (const s of spots) {
    const { result } = await checkFarm(squareAround(Number(s.longitude), Number(s.latitude), 100), maps);
    rows.push({ ...s, mapForest: result.forestHa / result.farmHa >= FOREST_SHARE, mapLoss: result.lossHa >= LOSS_HA, forestHa: result.forestHa, lossHa: result.lossHa } as Record<string, any>);
  }

  const land: Record<string, string> = { forest: "Forest", orchard: "Orchard", planted_timber: "Planted timber", planted_unsure: "Planted trees, type unclear", farm: "Farm land", cleared: "Cleared land", built: "Buildings", mixed: "Mixed", unsure: "Unsure" };
  const landRows = Object.entries(land).flatMap(([key, label]) => {
    const all = rows.filter((r) => r.land_in_2020 === key);
    return all.length ? [`| ${label} | ${all.length} | ${all.filter((r) => r.mapForest).length} | ${all.filter((r) => !r.mapForest).length} |`] : [];
  });
  const scoredLand = rows.filter((r) => !["mixed", "unsure"].includes(r.land_in_2020));
  const landOk = scoredLand.filter((r) => r.mapForest === (r.land_in_2020 === "forest"));

  const planted = rows.filter((r) => ["orchard", "planted_timber", "planted_unsure"].includes(r.land_in_2020));
  const loss = (label: string, map: boolean) => rows.filter((r) => r.trees_removed_2021_to_2025 === label && r.mapLoss === map).length;
  const scoredLoss = rows.filter((r) => ["yes", "no"].includes(r.trees_removed_2021_to_2025));
  const lossOk = scoredLoss.filter((r) => r.mapLoss === (r.trees_removed_2021_to_2025 === "yes"));
  const sure = (list: typeof rows) => list.filter((r) => r.how_sure !== "low");

  const wrong = [...new Set([...scoredLand.filter((r) => !landOk.includes(r)), ...scoredLoss.filter((r) => !lossOk.includes(r))])].sort((a, b) => a.id - b.id);

  const text = `# Agreement test

We compared the two satellite maps with labels made by looking at dated satellite pictures of ${rows.length} spots near Saharanpur. Each spot is a square of 1 hectare.

**An AI assistant made the labels.** It saw only the pictures and coordinates, not our map results. A person has not checked them yet.

**This is not an accuracy figure for Saharanpur.** The spots were picked from four kinds of map result, not at random, and ${rows.length} spots is a small number.

## Was it forest in 2020?

The forest map agreed with the label on **${landOk.length} of ${scoredLand.length}** spots. Without the labels marked "low" certainty, it was ${sure(landOk).length} of ${sure(scoredLand).length}. Mixed and unsure spots are not scored.

| Label from the pictures | Spots | Map says forest | Map says not forest |
|---|---|---|---|
${landRows.join("\n")}

## Were trees removed in 2021 to 2025?

The tree-loss map agreed with the label on **${lossOk.length} of ${scoredLoss.length}** spots. Without the "low" certainty labels, it was ${sure(lossOk).length} of ${sure(scoredLoss).length}. ${rows.length - scoredLoss.length} unsure spots are not scored.

| Label from the pictures | Map shows loss | Map shows no loss |
|---|---|---|
| Trees removed | ${loss("yes", true)} | ${loss("yes", false)} |
| Not removed | ${loss("no", true)} | ${loss("no", false)} |

## Every spot where they disagreed

| Spot | Place | Label: land, trees removed | Map: forest, later loss | Certainty | Note |
|---|---|---|---|---|---|
${wrong.map((r) => `| ${r.id} | ${r.latitude}, ${r.longitude} | ${land[r.land_in_2020]}, ${r.trees_removed_2021_to_2025} | ${r.forestHa.toFixed(2)} ha, ${r.lossHa.toFixed(2)} ha | ${r.how_sure} | ${r.notes} |`).join("\n")}

## What the numbers mean

- The forest map called ${planted.filter((r) => r.mapForest).length} of ${planted.length} orchard or planted spots "forest". This is why the app asks a person to review a forest warning instead of rejecting the farm.
- The tree-loss map showed only ${loss("yes", true)} of the ${loss("yes", true) + loss("yes", false)} removals that the labels report. Several of the missed ones are thin tree lines or partly thinned spots. So "No mapped alert" can't prove that no trees were cut.

## Limits of the labels

- 13 spots have no dated picture between 2014 and 2020, so their 2020 land use is inferred.
- For 8 spots the newest picture is from December 2021 to February 2024. A later removal can't be seen there.
- Spots 11, 32 and 37 may have lost their trees after 2025, and spots 8, 22 and 33 may have lost them before 2021.
- The labeller repeated 8 spots, turned around and without numbers, and gave the same answers. That is a weak check, because it was the same labeller on the same day.

## Rules, fixed before the first run

- The map calls a spot forest when forest covers at least half of it.
- The map shows later loss when it covers at least 0.05 ha. The app itself is stricter: any recorded loss needs a review.
- All labels are in [data/labels.csv](../data/labels.csv). \`npm test\` works the numbers out again and fails if this page is out of date.
`;
  await expect(text).toMatchFileSnapshot("../docs/results.md");
}, 30_000);
