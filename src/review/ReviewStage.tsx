import { centroid } from "@turf/turf";
import type { Polygon } from "geojson";
import * as maplibregl from "maplibre-gl";
import type { Map as MapLibreMap } from "maplibre-gl";
import { useEffect, useRef, useState } from "react";
import { PICTURE_CREDIT, RELEASES, SHOW_ESRI_PICTURES, captureDate, pictureTiles, waybackLink, type PictureRelease } from "../map/basemaps";
import "../map/setup";
import type { Farm } from "../types";
import { formatDate, formatMonth } from "../ui/words";

const centreOf = (geometry: Polygon) => centroid(geometry).geometry.coordinates as [number, number];

export interface PictureDates {
  before?: string;
  after?: string;
}

function pictureMap(container: HTMLElement, release: PictureRelease, geometry: Polygon): MapLibreMap {
  // On a phone the pictures are small, so step back until the whole farm fits.
  const side = Math.min(container.clientWidth, container.clientHeight) || 200;
  const map = new maplibregl.Map({
    container,
    center: centreOf(geometry),
    zoom: Math.min(15.6, 15.6 + Math.log2(side / 215)),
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
  const [dates, setDates] = useState<Partial<Record<keyof typeof RELEASES, string | null>>>({});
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
    setDates(knownDates ?? {}); // never keep the dates of another farm
    if (!knownDates)
      for (const name of ["before", "middle", "latest"] as const)
        captureDate(RELEASES[name], lon, lat).then((date) => live && setDates((d) => ({ ...d, [name]: date })));
    return () => {
      live = false;
    };
  }, [lon, lat, knownDates]);

  useEffect(() => {
    onDates({ before: dates.before ?? undefined, after: dates[after] ?? undefined });
  }, [dates, after, onDates]);

  const caption = (release: PictureRelease, date: string | null | undefined) => (
    <>
      <strong title={`Published by Esri on ${formatDate(release.published)}`}>{date ? formatDate(date) : date === null ? "Date not known" : "Finding the date"}</strong>
      {date && <span>{date <= "2020-12-31" ? "Before" : "After"} the EU's cut-off<span className="wide-only"> date, 31 December 2020</span></span>}
    </>
  );
  // Buttons carry the real date of the picture, so they can't disagree with it.
  const label = (name: "middle" | "latest", spare: string) => (dates[name] ? formatMonth(dates[name]) : spare);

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
        <div ref={left} className="picture" role="img" aria-label="Satellite picture from before 31 December 2020" />
        <figcaption>{caption(RELEASES.before, dates.before)}</figcaption>
      </figure>
      <figure>
        <div ref={right} className="picture" role="img" aria-label="Later satellite picture" />
        <figcaption>{caption(RELEASES[after], dates[after])}</figcaption>
      </figure>
      <div className="review-bar">
        <div className="segmented" role="group" aria-label="Later picture">
          <button type="button" aria-pressed={after === "middle"} onClick={() => setAfter("middle")}>{label("middle", "In between")}</button>
          <button type="button" aria-pressed={after === "latest"} onClick={() => setAfter("latest")}>{label("latest", "Newest")}</button>
        </div>
        <p>
          {failed ? "Some pictures didn't load. " : ""}
          {PICTURE_CREDIT}. <a href={waybackLink(lon, lat)} target="_blank" rel="noreferrer">See more dates</a>
        </p>
      </div>
    </div>
  );
}
