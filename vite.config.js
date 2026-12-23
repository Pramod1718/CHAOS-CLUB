import { defineConfig } from "vite";

export default defineConfig({
  // CrazyGames hosts builds below a game-specific URL path.
  // Relative asset URLs keep the exported ZIP working inside its iframe.
  base: "./",
  build: {
    target: "es2022",
    sourcemap: false,
    emptyOutDir: true
  }
});
