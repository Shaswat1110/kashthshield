import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useRef, useState } from "react";
import { PICTURE_CREDIT, RELEASES, SHOW_ESRI_PICTURES, STREET_STYLE, pictureTiles } from "../map/basemaps";

/** A small map with a pin at the farm. The passport holds one point, not the outline. */
export default function PlaceMap({ lat, lon, name }: { lat: number; lon: number; name: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [broken, setBroken] = useState(false);
  useEffect(() => {
    let map: maplibregl.Map;
    try {
      map = new maplibregl.Map({
        container: box.current!,
        center: [lon, lat],
        zoom: SHOW_ESRI_PICTURES ? 15.5 : 13,
        maxZoom: 18,
        dragRotate: false,
        cooperativeGestures: true,
        attributionControl: { compact: false },
        style: SHOW_ESRI_PICTURES
          ? { version: 8, sources: { picture: { type: "raster", tiles: [pictureTiles(RELEASES.latest)], tileSize: 256, maxzoom: 17, attribution: PICTURE_CREDIT } }, layers: [{ id: "picture", type: "raster", source: "picture" }] }
          : STREET_STYLE,
      });
    } catch {
      setBroken(true); // no WebGL: the coordinates below still show the place
      return;
    }
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
    new maplibregl.Marker({ color: "#a81f2e" }).setLngLat([lon, lat]).addTo(map);
    return () => map.remove();
  }, [lat, lon]);
  return (
    <div className="place">
      {!broken && <div ref={box} className="place-map" role="region" aria-label={`Satellite picture of ${name}`} />}
      <p className="small">Location: {lat.toFixed(5)} north, {lon.toFixed(5)} east</p>
    </div>
  );
}
