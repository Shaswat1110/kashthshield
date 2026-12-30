import "@fontsource-variable/commissioner/wght.css";
import "@fontsource-variable/crimson-pro/wght.css";
import "maplibre-gl/dist/maplibre-gl.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BASE } from "./site";
import App from "./ui/App";
import PassportPage from "./ui/PassportPage";
import { followPointer } from "./ui/glow";
import "./ui/style.css";

followPointer();

const passportId = location.pathname.slice(BASE.length).match(/^p\/([^/]+)\/?$/)?.[1];

createRoot(document.getElementById("root")!).render(
  <StrictMode>{passportId ? <PassportPage id={passportId} /> : <App />}</StrictMode>,
);
