// Copies dist/index.html → dist/404.html so GitHub Pages serves the SPA
// router on deep links instead of its default 404 page.
import { copyFileSync } from "node:fs";
import { resolve } from "node:path";

const dist = resolve(process.cwd(), "dist");
copyFileSync(resolve(dist, "index.html"), resolve(dist, "404.html"));
console.log("postbuild: copied dist/index.html → dist/404.html");
