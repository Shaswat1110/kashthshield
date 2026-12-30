# KashthShield

**[Open the app](https://kashthshield.vercel.app/)** or **[start with the demo](https://kashthshield.vercel.app/#demo=1)** ([second copy on GitHub Pages](https://shaswat1110.github.io/kashthshield/))

**See where your wood really came from.** KashthShield helps a wood exporter in Saharanpur look into satellite deforestation warnings, and keeps unexplained wood out of a shipment to the European Union (EU).

Built for Hack Uttar Pradesh 2026.

![First screen of the app: see where your wood really came from](docs/home.jpg)

## The problem

The EU's deforestation rules ask for the location of the land where wood was grown, and for proof that forest was not cleared there after 31 December 2020. Saharanpur carvers mostly buy mango, sheesham and other farm-grown wood. Satellite maps can mistake an orchard for a forest, so an honest farm can get a warning. Wood from many farms is also mixed in one workshop, so one unknown log can spoil a whole batch.

## What it does

1. **Check a farm.** Draw a farm on the map. The browser measures how much of it was forest in 2020, how much lost trees later, and how much is both.
2. **Review a warning.** Compare dated satellite pictures side by side, add evidence and give a reason. The original warning always stays on the record.
3. **Track the wood.** Weights are followed from log to finished batch. If unknown wood is mixed into a batch, the whole batch stays blocked.
4. **Check the shipment.** Only when every source is explained can you download the farm location file (GeoJSON) and make a passport.
5. **Verify a passport.** The buyer scans a QR code. If one number was changed after signing, the check fails.

![The path of the wood from farm to shipment. Wood without papers is red and blocks the shipment.](docs/wood-path.png)

The app starts empty and keeps your farms and wood in your own browser. Tap **Demo** for a seven-step tour with sample data. The demo never touches your own work.

## How the farm check decides

1 hectare (ha) is a square with sides of 100 metres, about 2.5 acres.

| Result | Rule |
|---|---|
| No warning | Less than 0.05 ha of 2020 forest and no recorded tree loss |
| High risk | At least 0.2 ha was forest in 2020 **and** lost trees in 2021 to 2025, and some of it is more than 15 m inside the outline |
| Needs a review | Everything in between, including farms under 0.5 ha |
| Can't check | Any part of the farm is outside the map area |

A person can clear "Needs a review". Nobody can clear "High risk" in the app: the land needs a visit, and its outline is locked. A review and a result count only for the exact outline that was checked, and once wood is recorded from a farm its outline is fixed.

The two maps have different pixel sizes, but one tree-loss pixel covers exactly 3 by 3 forest pixels. So the app cuts the farm outline against every map cell and adds up the exact shared area.

## Run it

You need Node.js 22 or newer.

```bash
npm install
npm run dev      # open the address it prints
npm test         # rules, weights, location file and passport tests
npm run build
```

The map files are already in `public/rasters`. To rebuild them, run `scripts/prepare_maps.py` (Python with `rasterio` and `numpy`). `scripts/reference_check.py` works out the expected areas separately in Python, and the tests compare the app with it.

## Code map

| Folder | Job |
|---|---|
| `src/check` | Reads the maps, measures a farm and applies the rules |
| `src/map`, `src/review` | Map, drawing and picture comparison |
| `src/batches` | Weights, mixing and the shipment gate |
| `src/export` | EU location file. Checks the shipment gate again before every export |
| `src/passport` | Signature check, QR code and drafts |
| `src/ui` | Screens |
| `scripts` | Map preparation and passport signing |

There is no server, account or database. If GitHub Pages is slow, the two map files also load from a public copy of this repository on jsDelivr, and the app checks that the copy is identical. Farm outlines stay in the browser, and every farm is checked again when the app opens. A draft passport link holds its data in the part after `#`, which browsers don't send to the server.

## Agreement test

We compared the maps with labels made from dated pictures of 40 spots. The forest map agreed on 30 of 35 scored spots, and the tree-loss map on 28 of 35. The forest map called 5 of 7 orchard or planted spots "forest", which is why the app has a review step. An AI assistant made the labels without seeing the map results, and this is not an accuracy figure for Saharanpur. Details and every disagreement: [docs/results.md](docs/results.md).

## Limits

- Growers, weights and papers in the demo are **sample data**. The satellite maps are real.
- Passports that you make in the app are **unsigned drafts**. Signing needs a secret key, and a key inside a public web page could be copied. We signed the two sample passports offline. A real service would sign on a small server.
- It covers the Saharanpur area only (77.3 to 77.9° E, 29.8 to 30.4° N).
- Tree-loss data ends in 2025, and maps can be wrong. "No warning" does not mean "legal" or "approved".
- Reviewers type their own names, so a review shows who took responsibility, not a verified identity.
- A signature shows that a passport was not changed. It does not show that the facts are true.
- The location file follows the EU's published format, but we could not test it inside the EU system.
- We have not interviewed an exporter yet. The need is based on published statements by the Export Promotion Council for Handicrafts (EPCH).

## Data and libraries

| Source | Use |
|---|---|
| [JRC Global Forest Cover 2020, version 4](https://forobs.jrc.ec.europa.eu/GFC) (European Commission) | Forest in 2020 |
| [Global Forest Change v1.13](https://storage.googleapis.com/earthenginepartners-hansen/GFC-2025-v1.13/download.html), Hansen/UMD/Google/USGS/NASA, CC BY 4.0. Hansen et al., *Science* 342, 2013 | Tree loss, 2001 to 2025 |
| [Esri World Imagery Wayback](https://livingatlas.arcgis.com/wayback/) | Dated pictures, loaded live with credit and not stored here |
| [OpenFreeMap](https://openfreemap.org), OpenMapTiles, OpenStreetMap contributors | Street map |

React, TypeScript, Vite, MapLibre GL JS, geotiff.js, Turf, TweetNaCl, qrcode, Vitest and the Commissioner and Crimson Pro fonts (SIL Open Font License).

We used AI coding tools (Claude Code, and Codex for review) to help build and test this project.
