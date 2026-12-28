# Agreement test

We compared the two satellite maps with labels made by looking at dated satellite pictures of 40 spots near Saharanpur. Each spot is a square of 1 hectare.

**An AI assistant made the labels.** It saw only the pictures and coordinates, not our map results. A person has not checked them yet.

**This is not an accuracy figure for Saharanpur.** The spots were picked from four kinds of map result, not at random, and 40 spots is a small number.

## Was it forest in 2020?

The forest map agreed with the label on **30 of 35** spots. Without the labels marked "low" certainty, it was 26 of 29. Mixed and unsure spots are not scored.

| Label from the pictures | Spots | Map says forest | Map says not forest |
|---|---|---|---|
| Forest | 19 | 19 | 0 |
| Orchard | 4 | 2 | 2 |
| Planted trees, type unclear | 3 | 3 | 0 |
| Farm land | 9 | 0 | 9 |
| Mixed | 1 | 1 | 0 |
| Unsure | 4 | 3 | 1 |

## Were trees removed in 2021 to 2025?

The tree-loss map agreed with the label on **28 of 35** spots. Without the "low" certainty labels, it was 25 of 29. 5 unsure spots are not scored.

| Label from the pictures | Map shows loss | Map shows no loss |
|---|---|---|
| Trees removed | 3 | 6 |
| Not removed | 1 | 25 |

## Every spot where they disagreed

| Spot | Place | Label: land, trees removed | Map: forest, later loss | Certainty | Note |
|---|---|---|---|---|---|
| 6 | 29.99388, 77.88212 | Orchard, no | 1.00 ha, 0.00 ha | medium | dense tree crowns, rows visible nearby |
| 8 | 30.20538, 77.57412 | Farm land, yes | 0.00 ha, 0.00 ha | low | tall crop and fields; leafless tree block on west/north-west side is gone by the 2022 picture; could have gone in 2020; newest picture is from 2026 |
| 9 | 30.01512, 77.86812 | Orchard, yes | 1.00 ha, 0.00 ha | low | small gap in orchard became larger; only part of the trees gone |
| 11 | 30.25687, 77.63762 | Mixed, yes | 0.94 ha, 0.00 ha | medium | trees, scrub and small opening; west side turned into bare field, trees remain in east; newest picture is from 2026, so date of removal is uncertain (trees still there 2021-12-17) |
| 17 | 29.96012, 77.61838 | Orchard, no | 0.00 ha, 0.74 ha | medium | large round crowns with gaps; newest picture is 2024-02-07, later removal cannot be seen |
| 21 | 30.39788, 77.30512 | Planted trees, type unclear, unsure | 1.00 ha, 0.92 ha | low | even dense block with straight edges; crowns much smaller in newest picture, may be cut and regrown or image quality |
| 22 | 29.88462, 77.85462 | Farm land, yes | 0.00 ha, 0.00 ha | medium | only thin tree lines inside fields; they are gone by the 2022 picture; could have gone in 2020 |
| 32 | 30.33662, 77.37312 | Planted trees, type unclear, yes | 1.00 ha, 0.95 ha | high | dense even tree block, fully cleared; planted or natural not certain; newest picture is from 2026, so date of removal is uncertain (trees still there 2021-11-25) |
| 33 | 30.21038, 77.61912 | Farm land, yes | 0.00 ha, 0.00 ha | low | tree line between fields gone by the 2022 picture, could have gone in 2020; young planted rows in newest picture; newest picture is from 2026 |
| 37 | 30.33738, 77.39288 | Planted trees, type unclear, yes | 1.00 ha, 0.85 ha | medium | tall dense tree block, all cleared; removal clear, planted or natural forest not certain; newest picture is from 2026, so date of removal is uncertain (trees still there 2021-11-25) |
| 40 | 30.07962, 77.34812 | Forest, yes | 0.98 ha, 0.00 ha | medium | west half much more open in newest picture; first picture dark |

## What the numbers mean

- The forest map called 5 of 7 orchard or planted spots "forest". This is why the app asks a person to review a forest warning instead of rejecting the farm.
- The tree-loss map showed only 3 of the 9 removals that the labels report. Several of the missed ones are thin tree lines or partly thinned spots. So "No mapped alert" can't prove that no trees were cut.

## Limits of the labels

- 13 spots have no dated picture between 2014 and 2020, so their 2020 land use is inferred.
- For 8 spots the newest picture is from December 2021 to February 2024. A later removal can't be seen there.
- Spots 11, 32 and 37 may have lost their trees after 2025, and spots 8, 22 and 33 may have lost them before 2021.
- The labeller repeated 8 spots, turned around and without numbers, and gave the same answers. That is a weak check, because it was the same labeller on the same day.

## Rules, fixed before the first run

- The map calls a spot forest when forest covers at least half of it.
- The map shows later loss when it covers at least 0.05 ha. The app itself is stricter: any recorded loss needs a review.
- All labels are in [data/labels.csv](../data/labels.csv). `npm test` works the numbers out again and fails if this page is out of date.
