// Kiến trúc frontend (chạy: npm run check:arch, CI chạy kèm build).
//   app/        route: chỉ ghép các feature lại, không chứa logic.
//   features/   từng tính năng (shell, home, posts, roadmap, auth…); code chỉ chạy trên server nằm trong features/*/server.
//   components/ui  component shadcn, không biết gì về tính năng.
//   lib/        tiện ích dùng chung (i18n, cn).
/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    { name: "no-circular", severity: "error", from: {}, to: { circular: true } },
    { name: "ui-is-generic", comment: "components/ui không import feature hay route", severity: "error", from: { path: "^src/components" }, to: { path: "^src/(features|app)/" } },
    { name: "lib-is-generic", comment: "lib không import feature hay route", severity: "error", from: { path: "^src/lib" }, to: { path: "^src/(features|app)/" } },
    { name: "features-not-app", comment: "feature không import route", severity: "error", from: { path: "^src/features" }, to: { path: "^src/app/" } },
    { name: "server-code-stays-on-server", comment: "features/*/server chỉ được dùng từ route hoặc từ server code khác", severity: "error", from: { path: "^src/features/[^/]+/(components|[^/]+\\.tsx$)", pathNot: "^src/features/[^/]+/server" }, to: { path: "^src/features/[^/]+/server/", dependencyTypes: ["local", "aliased", "aliased-tsconfig"], dependencyTypesNot: ["type-only"] } },
    { name: "no-orphans", severity: "warn", from: { orphan: true, pathNot: ["\\.d\\.ts$", "(^|/)\\.[^/]+\\.(js|cjs|mjs|ts)$", "next\\.config\\.ts$", "src/proxy\\.ts$", "src/instrumentation-client\\.ts$", "src/app/"] }, to: {} },
  ],
  options: {
    doNotFollow: { path: "node_modules" },
    tsConfig: { fileName: "tsconfig.json" },
    tsPreCompilationDeps: true,
    enhancedResolveOptions: { exportsFields: ["exports"], conditionNames: ["import", "require", "node", "default", "types"] },
  },
};
