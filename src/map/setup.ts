import { setWorkerUrl } from "maplibre-gl";
// The map library draws streets in a background worker. Vite has to bundle that file for us.
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";

setWorkerUrl(workerUrl);
