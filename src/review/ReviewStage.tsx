import type { Polygon } from "geojson";
import * as maplibregl from "maplibre-gl";
import type { Map as MapLibreMap } from "maplibre-gl";
import { useEffect, useRef, useState } from "react";
import { PICTURE_CREDIT, RELEASES, SHOW_ESRI_PICTURES, captureDate, pictureTiles, waybackLink, type PictureRelease } from "../map/basemaps";
import { centreOf } from "../map/MapStage";
import type { Farm } from "../types";
import { formatDate } from "../ui/words";

export interface PictureDates {
  before?: string;
  after?: string;
}

function pictureMap(container: HTMLElement, release: PictureRelease, geometry: Polygon): MapLibreMap {
  const map = new maplibregl.Map({
    container,
    center: centreOf(geometry),
    zoom: 15.6,
    maxZoom: 18.5,
    minZoom: 13,
    dragRotate: false,
    attributionControl: false,
    style: {
      version: 8,
      sources: {
        picture: { type: "raster", tiles: [pictureTiles(release)], tileSize: 256, maxzoom: 17 },
        farm: { type: "geojson", data: { type: "Feature", properties: {}, geometry } },
      },
      layers: [
        { id: "picture", type: "raster", source: "picture" },
        { id: "farm", type: "line", source: "farm", paint: { "line-color": "#ffe14d", "line-width": 2.5 } },
      ],
    },
  });
  map.touchZoomRotate.disableRotation();
  return map;
}

/** Keeps the two pictures on the same place while the user moves either one. */
function link(a: MapLibreMap, b: MapLibreMap) {
  let busy = false;
  const follow = (from: MapLibreMap, to: MapLibreMap) =>
    from.on("move", () => {
      if (busy) return;
      busy = true;
      to.jumpTo({ center: from.getCenter(), zoom: from.getZoom() });
      busy = false;
    });
  follow(a, b);
  follow(b, a);
}

interface Props {
  farm: Farm;
  knownDates?: { before: string; middle: string; latest: string };
  onDates: (dates: PictureDates) => void;
}

export default function ReviewStage({ farm, knownDates, onDates }: Props) {
  const left = useRef<HTMLDivElement>(null);
  const right = useRef<HTMLDivElement>(null);
  const [after, setAfter] = useState<"middle" | "latest">("latest");
  const [dates, setDates] = useState<{ before?: string | null; after?: string | null }>({});
  const [failed, setFailed] = useState(false);
  const [lon, lat] = centreOf(farm.geometry);

  useEffect(() => {
    if (!SHOW_ESRI_PICTURES) return;
    let a: MapLibreMap | undefined;
    let b: MapLibreMap;
    try {
      a = pictureMap(left.current!, RELEASES.before, farm.geometry);
      b = pictureMap(right.current!, RELEASES[after], farm.geometry);
    } catch {
      a?.remove();
      setFailed(true); // no WebGL: the Wayback link below still works
      return;
    }
    link(a, b);
    a.on("error", () => setFailed(true));
    b.on("error", () => setFailed(true));
    return () => {
      a?.remove();
      b.remove();
    };
  }, [farm.geometry, after]);

  useEffect(() => {
    let live = true;
    const save = (before: string | null, later: string | null) => {
      if (!live) return;
      setDates({ before, after: later });
      onDates({ before: before ?? undefined, after: later ?? undefined });
    };
    setDates({});
    onDates({}); // never keep the dates of another farm or picture
    if (knownDates) save(knownDates.before, knownDates[after]);
    else Promise.all([captureDate(RELEASES.before, lon, lat), captureDate(RELEASES[after], lon, lat)]).then(([x, y]) => save(x, y));
    return () => {
      live = false;
    };
  }, [lon, lat, after, knownDates, onDates]);

  const caption = (release: PictureRelease, date: string | null | undefined) => (
    <>
      <strong>{date ? formatDate(date) : date === null ? "Picture date not available" : "Looking up the picture date"}</strong>
      <span>Published by Esri on {formatDate(release.published)}</span>
    </>
  );

  if (!SHOW_ESRI_PICTURES)
    return (
      <div className="review-off">
        <p>Pictures are turned off in this version.</p>
        <a href={waybackLink(lon, lat)} target="_blank" rel="noreferrer">Open this place in Esri Wayback</a>
      </div>
    );

  return (
    <div className="review-stage">
      <figure>
        <div ref={left} className="picture" role="img" aria-label="Satellite picture from before the cut-off date" />
        <figcaption>{caption(RELEASES.before, dates.before)}</figcaption>
      </figure>
      <figure>
        <div ref={right} className="picture" role="img" aria-label="Later satellite picture" />
        <figcaption>{caption(RELEASES[after], dates.after)}</figcaption>
      </figure>
      <div className="review-bar">
        <div className="segmented" role="group" aria-label="Later picture">
          <button type="button" aria-pressed={after === "middle"} onClick={() => setAfter("middle")}>Around 2022</button>
          <button type="button" aria-pressed={after === "latest"} onClick={() => setAfter("latest")}>Newest</button>
        </div>
        <p>
          {failed ? "Some pictures didn't load. Use the Wayback link to see this place. " : ""}
          {PICTURE_CREDIT}. <a href={waybackLink(lon, lat)} target="_blank" rel="noreferrer">Open in Esri Wayback</a>
        </p>
      </div>
    </div>
  );
}
