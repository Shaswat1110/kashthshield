/** The folder the site is served from: "/" at home, "/kashthshield/" on GitHub Pages. */
export const BASE = import.meta.env.BASE_URL;

/** Full address of the site without a final slash, for links and QR codes. */
export const siteAddress = () => location.origin + BASE.replace(/\/$/, "");
