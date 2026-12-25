import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// TriadLab is embedded into the portal via a sandboxed iframe served from
// website/public/app/. Relative asset paths ("./") make the bundle work at any
// GitHub Pages subpath without knowing the repository name at build time.
export default defineConfig({
  base: "./",
  plugins: [react()],
  test: {
    environment: "node",
    include: ["src/engine/**/*.test.ts"],
  },
});
