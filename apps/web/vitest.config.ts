import path from "node:path";
import { defineConfig } from "vitest/config";

// Cùng alias với tsconfig.json, để test import được module dùng @/… và @shared/… (dữ liệu chung ở gốc repo).
// tsconfigRaw: file dữ liệu ở gốc repo nằm dưới tsconfig.json của site Astro cũ (extends "astro/…"), mà apps/web không cài astro.
export default defineConfig({
  esbuild: { tsconfigRaw: JSON.stringify({ compilerOptions: { jsx: "react-jsx" } }) },
  resolve: {
    alias: {
      "@shared": path.resolve(__dirname, "../../src"),
      "@": path.resolve(__dirname, "src"),
    },
  },
});
