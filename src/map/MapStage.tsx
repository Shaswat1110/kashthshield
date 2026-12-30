import { bbox } from "@turf/turf";
import type { Feature, FeatureCollection, Polygon, Position } from "geojson";
import * as maplibregl from "maplibre-gl";
import type { GeoJSONSource, Map as MapLibreMap, MapMouseEvent } from "maplibre-gl";
import { useEffect, useRef, useState } from "react";
import { BOUNDS } from "../check/grid";
import type { CellImage } from "../check/measure";
import { BASE } from "../site";
import type { Farm } from "../types";
import { verdictOf } from "../ui/FarmPanel";
import { AREA_CORNERS, PICTURE_CREDIT, RELEASES, SHOW_ESRI_PICTURES, START_STYLE, STREET_CREDIT, loadStreets, pictureTiles } from "./basemaps";
import { isPhone } from "../ui/phone";
import { cellPicture } from "./cellPicture";
import "./setup";

export interface Layers {
  forest: boolean;
  loss: boolean;
  satellite: boolean;
}

interface Props {
  farms: Farm[];
  selected: Farm | null;
  cells: CellImage | null;
  preview: Polygon | null;
  layers: Layers;
  /** Corners placed so far, or null when the user isn't drawing. */
  drawing: Position[] | null;
  editing: boolean;
  /** The map is part of a page that scrolls, so a plain scroll must move the page and not the map. */
  inPage: boolean;
  onTap: (lon: number, lat: number) => void;
  onPickFarm: (id: string) => void;
  onMoveCorner: (geometry: Polygon) => void;
}

const EMPTY: FeatureCollection = { type: "FeatureCollection", features: [] };
const STATUS_COLOUR = ["match", ["get", "status"], "clear", "#1f7a4d", "reviewed", "#1d4f91", "review", "#b27700", "high", "#b4232f", "held", "#b4232f", "#51606b"];

const outline = (geometry: Feature["geometry"] | null): FeatureCollection =>
  geometry ? { type: "FeatureCollection", features: [{ type: "Feature", properties: {}, geometry }] } : EMPTY;

/** Everything we draw on top of the street map. Runs again if the background has to change. */
function addLayers(map: MapLibreMap) {
  if (map.getSource("farms")) return;
  if (SHOW_ESRI_PICTURES) {
    map.addSource("satellite", {
      type: "raster",
      tiles: [pictureTiles(RELEASES.latest)],
      tileSize: 256,
      maxzoom: 17,
      attribution: PICTURE_CREDIT,
    });
    map.addLayer({ id: "satellite", type: "raster", source: "satellite", layout: { visibility: "none" } });
  }
  for (const name of ["forest", "loss", "cleared"] as const) {
    map.addSource(name, { type: "image", url: `${BASE}overlays/${name}.png`, coordinates: AREA_CORNERS });
    map.addLayer({
      id: name,
      type: "raster",
      source: name,
      paint: { "raster-opacity": name === "forest" ? 0.4 : 0.9, "raster-resampling": "nearest", "raster-fade-duration": 0 },
    });
  }
  const [a, b, c, d] = AREA_CORNERS;
  map.addSource("area", { type: "geojson", data: outline({ type: "LineString", coordinates: [a, b, c, d, a] }) });
  map.addLayer({ id: "area", type: "line", source: "area", paint: { "line-color": "#163828", "line-width": 1.5, "line-dasharray": [4, 3] } });

  for (const id of ["farms", "preview", "drawing"]) map.addSource(id, { type: "geojson", data: EMPTY });
  const colour = STATUS_COLOUR as unknown as string;
  map.addLayer({ id: "farms-fill", type: "fill", source: "farms", paint: { "fill-color": colour, "fill-opacity": 0.08 } });
  map.addLayer({ id: "farms-halo", type: "line", source: "farms", paint: { "line-color": "#ffffff", "line-width": 6 } });
  map.addLayer({ id: "farms-line", type: "line", source: "farms", paint: { "line-color": colour, "line-width": 3 } });
  map.addLayer({ id: "preview-line", type: "line", source: "preview", paint: { "line-color": "#1d4f91", "line-width": 3, "line-dasharray": [2, 1] } });
  map.addLayer({ id: "drawing-line", type: "line", source: "drawing", paint: { "line-color": "#1d4f91", "line-width": 3 } });
  map.addLayer({ id: "drawing-points", type: "circle", source: "drawing", filter: ["==", ["geometry-type"], "Point"], paint: { "circle-radius": 6, "circle-color": "#ffffff", "circle-stroke-color": "#1d4f91", "circle-stroke-width": 3 } });
}

const AREA: [number, number, number, number] = [BOUNDS.west, BOUNDS.south, BOUNDS.east, BOUNDS.north];

function flyTo(map: MapLibreMap, farm: Pick<Farm, "geometry">, atOnce = false) {
  const [w, s, e, n] = bbox(farm.geometry);
  const calm = atOnce || matchMedia("(prefers-reduced-motion: reduce)").matches;
  map.fitBounds([w, s, e, n], { padding: isPhone() ? 28 : 90, maxZoom: 16.5, duration: calm ? 0 : 1200 });
}

export default function MapStage(props: Props) {
  const { farms, selected, cells, preview, layers, drawing, editing, inPage } = props;
  const box = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const latest = useRef(props);
  latest.current = props;
  const [ready, setReady] = useState(0);
  const [broken, setBroken] = useState(false);

  useEffect(() => {
    let map: MapLibreMap;
    try {
      map = new maplibregl.Map({
      container: box.current!,
      style: START_STYLE,
      bounds: AREA,
      fitBoundsOptions: { padding: 20 },
      maxZoom: 18.5,
      pixelRatio: Math.min(devicePixelRatio, 2), // sharper than the eye sees costs a phone a lot of time
      dragRotate: false,
      pitchWithRotate: false,
      attributionControl: { compact: true, customAttribution: [STREET_CREDIT, "Forest: EC JRC GFC2020 V4 | Tree loss: Hansen/UMD/Google/USGS/NASA"] },
      });
    } catch {
      setBroken(true); // no WebGL: the farm checks still work without the map
      return;
    }
    mapRef.current = map;
    map.touchZoomRotate.disableRotation();
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
    map.addControl(new maplibregl.ScaleControl(), "bottom-left");
    const done = () => {
      addLayers(map);
      setReady((n) => n + 1);
    };
    map.on("style.load", done);
    let gone = false;
    map.once("style.load", () => {
      // Without the live streets the picture stays, and the farm check still works.
      loadStreets().then((live) => {
        if (gone) return;
        if (live.sprite) map.setSprite(live.sprite as string);
        for (const [id, source] of Object.entries(live.sources)) map.addSource(id, source);
        const above = SHOW_ESRI_PICTURES ? "satellite" : "forest";
        for (const layer of live.layers) if (layer.type !== "background") map.addLayer(layer, above);
        map.once("idle", () => {
          if (gone) return;
          map.setPaintProperty("street-picture", "raster-opacity", 0);
          map.setLayoutProperty("start-towns", "visibility", "none");
        });
      }, () => {});
    });
    map.on("click", (e: MapMouseEvent) => {
      const p = latest.current;
      const hit = p.drawing ? [] : map.queryRenderedFeatures(e.point, { layers: map.getLayer("farms-fill") ? ["farms-fill"] : [] });
      const id = hit[0]?.properties?.id;
      if (id && id !== p.selected?.id) p.onPickFarm(String(id));
      else p.onTap(e.lngLat.lng, e.lngLat.lat);
    });
    // On a phone the credits start folded. The (i) button opens them.
    const credits = box.current!.querySelector(".maplibregl-ctrl-attrib");
    if (isPhone() && credits) {
      // The map library opens the credits by itself. On a small screen only a tap may do that.
      const close = () => { if (credits.classList.contains("maplibregl-compact-show")) credits.classList.remove("maplibregl-compact-show"); };
      const fold = new MutationObserver(close);
      close();
      fold.observe(credits, { attributeFilter: ["class"] });
      credits.querySelector(".maplibregl-ctrl-attrib-button")?.addEventListener("click", () => fold.disconnect(), { capture: true, once: true });
    }
    // Resizing stops a running flight, so skip it when nothing changed or the map is hidden.
    let hidden = false;
    const resize = new ResizeObserver(() => {
      const { clientWidth: w, clientHeight: h } = box.current ?? map.getContainer();
      const canvas = map.getCanvas();
      if (w && h && (w !== canvas.clientWidth || h !== canvas.clientHeight)) map.resize();
      // Coming back from another screen: put the chosen farm in the middle again.
      const farm = latest.current.selected;
      if (w && hidden && farm) flyTo(map, farm, true);
      hidden = !w;
    });
    resize.observe(box.current!);
    return () => {
      gone = true;
      resize.disconnect();
      map.remove();
      mapRef.current = null;
    };
  }, []);

  const setData = (id: string, data: FeatureCollection) => (mapRef.current?.getSource(id) as GeoJSONSource | undefined)?.setData(data);

  useEffect(() => {
    setData("farms", {
      type: "FeatureCollection",
      features: farms.map((f) => ({ type: "Feature", properties: { id: f.id, status: verdictOf(f) }, geometry: f.geometry })),
    });
  }, [farms, ready]);

  useEffect(() => {
    setData("preview", outline(preview));
    // From far away the checked square is only a dot, so go there.
    const map = mapRef.current;
    if (map && preview && map.getZoom() < 13.5) flyTo(map, { geometry: preview });
  }, [preview, ready]);

  useEffect(() => {
    if (!drawing) {
      setData("drawing", EMPTY);
      return;
    }
    const points: Feature[] = drawing.map((p) => ({ type: "Feature", properties: {}, geometry: { type: "Point", coordinates: p } }));
    if (drawing.length > 1) points.push({ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: drawing.length > 2 ? [...drawing, drawing[0]] : drawing } });
    setData("drawing", { type: "FeatureCollection", features: points });
  }, [drawing, ready]);

  useEffect(() => {
    if (mapRef.current) mapRef.current.getCanvas().style.cursor = drawing ? "crosshair" : "";
  }, [drawing]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const show = (id: string, on: boolean) => map.getLayer(id) && map.setLayoutProperty(id, "visibility", on ? "visible" : "none");
    show("forest", layers.forest);
    show("loss", layers.loss);
    show("cleared", layers.forest && layers.loss);
    show("satellite", layers.satellite);
  }, [layers, ready]);

  // The exact cells that were counted in the last check.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    if (map.getLayer("cells")) map.removeLayer("cells");
    if (map.getSource("cells")) map.removeSource("cells");
    if (!cells) return;
    map.addSource("cells", { type: "image", ...cellPicture(cells) });
    map.addLayer({ id: "cells", type: "raster", source: "cells", paint: { "raster-resampling": "nearest", "raster-fade-duration": 0 } }, "farms-halo");
  }, [cells, ready]);

  useEffect(() => {
    const gestures = mapRef.current?.cooperativeGestures;
    if (inPage) gestures?.enable();
    else gestures?.disable();
    // The map has another size on the homepage, so show the whole area again.
    const map = mapRef.current;
    const now = latest.current;
    if (map && !now.selected && !now.preview) {
      map.resize();
      map.fitBounds(AREA, { padding: 20, duration: 0 });
    }
  }, [inPage]);

  const selectedId = selected?.id;
  const lastSelected = useRef(selectedId);
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const before = lastSelected.current;
    lastSelected.current = selectedId;
    if (!selected) {
      // Back to the list of farms: show the whole area again, unless the visitor is looking at a spot or drawing.
      if (before && !preview && !drawing) {
        map.resize(); // the list gives the map more room
        map.fitBounds(AREA, { padding: 20, duration: 900 });
      }
      return;
    }
    map.resize(); // the map may have been hidden behind another screen
    flyTo(map, selected);
    // Only fly when another farm is picked, not on every edit.
  }, [selectedId]);

  // Corner handles for editing an outline.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !editing || !selected) return;
    const ring = selected.geometry.coordinates[0].slice(0, -1);
    const markers = ring.map((corner, i) => {
      const dot = document.createElement("div");
      dot.className = "corner-handle";
      dot.setAttribute("aria-label", `Corner ${i + 1}`);
      const marker = new maplibregl.Marker({ element: dot, draggable: true }).setLngLat(corner as [number, number]).addTo(map);
      marker.on("dragend", () => {
        const { lng, lat } = marker.getLngLat();
        const next = ring.map((p, k) => (k === i ? [lng, lat] : p));
        latest.current.onMoveCorner({ type: "Polygon", coordinates: [[...next, next[0]]] });
      });
      return marker;
    });
    return () => markers.forEach((m) => m.remove());
  }, [editing, selected]);

  if (broken)
    return <p className="map no-map">This browser can't draw the map. The farm list, wood and shipment steps still work.</p>;
  return <div ref={box} className="map" role="region" aria-label="Map of the Saharanpur area" data-ready={ready > 0} />;
}


