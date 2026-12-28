import "@fontsource-variable/anek-latin/wdth.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./map/setup";
import { BASE } from "./site";
import App from "./ui/App";
import PassportPage from "./ui/PassportPage";
import "./ui/style.css";

const passportId = location.pathname.slice(BASE.length).match(/^p\/([^/]+)\/?$/)?.[1];

createRoot(document.getElementById("root")!).render(
  <StrictMode>{passportId ? <PassportPage id={passportId} /> : <App />}</StrictMode>,
);
