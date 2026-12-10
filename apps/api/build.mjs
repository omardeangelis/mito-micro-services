// Bundles the backend into apps/api/dist/server.js, and the migrations job into
// apps/api/dist/migrate.js. The code under src/ is
// bundled (the `@/` alias comes from tsconfig.json); the packages stay in
// node_modules
import { build } from "esbuild"
import { fileURLToPath } from "node:url"

// The repo root: tsconfig.json, src/ and node_modules are there
const root = fileURLToPath(new URL("../..", import.meta.url))

// The workspace packages (packages/*) ship TypeScript sources: they go in the
// bundle like src/, while their own imports of packages stay external
const workspacePackages = {
  name: "workspace-packages",
  setup(build) {
    build.onResolve({ filter: /^@mito\// }, (args) => ({
      path: fileURLToPath(import.meta.resolve(args.path)),
    }))
  },
}

await build({
  absWorkingDir: root,
  entryPoints: ["apps/api/src/server.ts", "apps/api/src/migrate.ts"],
  outdir: "apps/api/dist",
  bundle: true,
  platform: "node",
  target: "node22",
  format: "esm",
  packages: "external",
  sourcemap: true,
  tsconfig: "tsconfig.json",
  alias: {
    "@sentry/nextjs": "./apps/api/src/shims/sentry.ts",
    "@/trpc/server": "./apps/api/src/shims/trpcServer.ts",
    // The route handlers answer with NextResponse. `next` has no `exports`
    // map, so Node resolves its subpaths only with the file's extension
    "next/server": "next/server.js",
  },
  plugins: [workspacePackages],
  logLevel: "info",
})
