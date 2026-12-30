# KashthShield

**See where your wood really came from.** KashthShield is a web app for wood exporters in Saharanpur, Uttar Pradesh. It helps them answer satellite deforestation warnings, and it keeps unexplained wood out of a shipment to the European Union (EU).

**[Open the live app](https://kashthshield.vercel.app/)** | **[Try the 7-step demo](https://kashthshield.vercel.app/#demo=1)** | **[Watch the video (2:35)](https://kashthshield.vercel.app/video.html)** | **Slides: [PDF](https://kashthshield.vercel.app/KashthShield.pdf), [PowerPoint](https://kashthshield.vercel.app/KashthShield.pptx)**

![First screen of the app, with the main buttons, an example passport and the map of Saharanpur](docs/home.jpg)

Built by Team Pravak (Shaswat Tiwari and Acheev Dhakar) for Hack Uttar Pradesh 2026, in the ODOP and Cultural Heritage Tech track. ODOP means One District One Product, and Saharanpur's product is wood carving. If the live app is slow, use the [second copy](https://shaswat1110.github.io/kashthshield/).

**Contents:** [Problem](#the-problem) | [How it works](#how-it-works) | [Main finding](#our-main-finding) | [What is different](#what-is-different) | [How it is built](#how-it-is-built) | [Run it](#run-it) | [Test results](#agreement-test) | [Limits](#limits) | [Credits](#data-and-libraries)

## The problem

Think of a mango wood picture frame carved in Saharanpur. Under the EU's deforestation rules, which [apply from 30 December 2026](https://trade.ec.europa.eu/access-to-markets/en/news/eudr-regulation-takes-effect-30-december-2026), the buyer in Europe has to know two things:

- Where did this wood grow?
- Was forest cleared there after 31 December 2020?

For a Saharanpur exporter, this is hard to answer:

- **Wood gets mixed.** Logs from many small farms meet in one workshop.
- **Maps make mistakes.** From space, an old mango orchard can look like a forest, so an honest farmer can get a warning.
- **One log is enough.** If unknown wood is mixed in and can't be separated, the whole product fails.

## How it works

The screenshots below are from the demo. Its growers, weights and papers are sample data, but the satellite maps and pictures are real.

### 1. Check the farm

The exporter draws the farm on the map. The app compares it with two satellite maps: forest in 2020, and trees lost since then.

![A farm south of the city with the result No warning](docs/step-1-check.jpg)

This farm gets **No warning**: there was no forest in 2020, and no trees were lost later.

![Cleared land near Behat with the result High risk. Most of the farm is red on the map](docs/high-risk.jpg)

This land is different. Red marks the part that was forest in 2020 and then lost its trees: 3.1 of 4 hectares. The result is **High risk**, and nobody can approve it in the app. Someone has to visit the land.

### 2. Settle a warning with evidence

![Two dated satellite pictures side by side, from December 2019 and April 2026, next to the review form](docs/step-2-review.jpg)

Many warnings are not that clear, so the app asks a person to look. They compare pictures from before and after the EU's date, add evidence such as a land record, and write a reason with their name. The first warning always stays on the record.

### 3. Track the wood

![A blocked shipment. A red line runs from wood without papers into the shipment](docs/step-3-blocked.jpg)

The app follows the weight from each farm to the finished batch. Here, someone added 30 kg of market wood without papers, so the shipment is **Blocked**. Loose wood like this can be taken out, and then the gate opens.

![The path of the wood. 10 kg of unknown wood goes into batch 2, which makes batch 2 and the shipment red](docs/wood-path.png)

Mixed wood is stricter. Here, 10 kg of unknown wood was already carved into batch 2, so it can't be taken out. The whole batch stays blocked.

### 4. Give the buyer proof

When every source is explained, the exporter can download the farm location file and make a passport with a QR code. The buyer scans it with a phone, with no app and no account.

![The same passport twice: verified on the left, and caught on the right after the weight was changed from 180 to 1,800 kg](docs/passport.jpg)

A signed passport also shows if it was changed. On the right, one extra zero turned 180 kg into 1,800 kg, and the check failed.

The real app starts empty and keeps your farms and wood in your own browser. The demo never touches your own work.

## Our main finding

![Satellite picture from 6 December 2019. Trees stand in straight rows inside the yellow square](docs/rows.jpg)

*Picture: Esri World Imagery Wayback, Maxar, Vantor.*

The 2020 forest map counts all 4 hectares of this land near Behat as forest. It gives the same result for a forest plot in the Shivalik hills. But this picture from December 2019, a year before the EU's date, already shows planted rows.

So a map alone can blame an honest farm, and ignoring the map could miss real clearing. That is why a person settles the warning. We call this land a "suspected orchard", because rows can also be a timber plantation.

## What is different

| What happens when… | Satellite map alone | KashthShield |
|---|---|---|
| a map calls an orchard a forest? | The farm just gets a warning | A person checks dated pictures and records why |
| unknown wood is mixed in? | It can't see the workshop | The whole batch is blocked, and you see why |
| land really was cleared? | It shows the loss | The wood stays blocked, and no button can approve it |
| someone changes a number? | Not covered | The signature check fails |

Other tracing products exist. Our focus is settling a satellite warning with dated evidence, in steps that one person can do on a phone.

## How it is built

```mermaid
flowchart LR
  M["Two satellite maps<br/>cut to our area"] --> C["Farm check<br/>exact overlap"]
  E["Esri Wayback<br/>dated pictures"] --> R["Review<br/>evidence, reason, name"]
  C --> R
  C --> G["Wood record and<br/>shipment gate"]
  R --> G
  G --> F["EU location file"]
  G --> P["Passport and QR code"]
  K["Signing key<br/>kept offline"] -.-> P
  P --> V["Buyer's phone<br/>signature check"]
```

- **It all runs in the browser.** There is no server, account or database. The two map files are about 620 KB together.
- **The gate can't be skipped by the screen.** Every result, weight and source is worked out again before a file is made.
- **126 automated tests** cover the rules, weights, location file and passports. GitHub runs them before every release.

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

If the site is slow, the two map files also load from a public copy of this repository on jsDelivr, and the app checks that the copy is identical. Farm outlines stay in the browser, and every farm is checked again when the app opens. A draft passport link holds its data in the part after `#`, which browsers don't send to the server.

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
| [Esri World Imagery Wayback](https://livingatlas.arcgis.com/wayback/) | Dated pictures. The app loads them live with credit and stores no copies. The video, slides and screenshots show parts of them, with credit |
| [OpenFreeMap](https://openfreemap.org), OpenMapTiles, OpenStreetMap contributors | Street map |

React, TypeScript, Vite, MapLibre GL JS, geotiff.js, Turf, TweetNaCl, qrcode, Vitest and the Commissioner and Crimson Pro fonts (SIL Open Font License).

We used AI coding tools (Claude Code, and Codex for review) to help build and test this project. The narration in the video is an AI voice made with [Qwen3-TTS](https://github.com/QwenLM/Qwen3-TTS) (Apache 2.0), and its background music is generated by our own script.
