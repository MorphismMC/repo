declare namespace Cloudflare {
  interface Env {
    // Injected via miniflare.bindings in vitest.config.ts — structurally
    // matches D1Migration[] from @cloudflare/vitest-plugin.
    TEST_MIGRATIONS: { name: string; queries: string[] }[]
  }
}
