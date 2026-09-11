import type { Severity } from "./types.ts";

export interface CheckDef {
  id: string;
  title: string;
  severity: Severity;
  why: string;
}

export const CHECK_CATALOG: CheckDef[] = [
  {
    id: "prisma-order",
    title: "Prisma migration replay order",
    severity: "P0",
    why: "ALTER before CREATE User makes fresh migrate fail.",
  },
  {
    id: "prisma-password-hash",
    title: "passwordHash present in history",
    severity: "P0",
    why: "Schema field must appear in some applied SQL.",
  },
  {
    id: "peer-count-constant",
    title: "No hardcoded 12,482 telemetry",
    severity: "P0",
    why: "Live node counts must come from pulse, not a seed constant.",
  },
  {
    id: "demo-flag-ui",
    title: "UI consumes _demo flag",
    severity: "P0",
    why: "API tags fake payloads; the console must label them.",
  },
  {
    id: "api-origin",
    title: "Worker API_ORIGIN not a dead host",
    severity: "P0",
    why: "Proxying to api.muhanai.com caused HTTP 522.",
  },
  {
    id: "auth-hook-return",
    title: "Auth hook returns after 401",
    severity: "P1",
    why: "Fastify onRequest must return or the handler still runs.",
  },
  {
    id: "timing-safe-key",
    title: "API key compared timing-safe",
    severity: "P1",
    why: "String !== leaks length and invites timing oracles.",
  },
  {
    id: "public-surface",
    title: "Computer-use / LLM / quorum not public",
    severity: "P1",
    why: "Those routes burn server quota if left on the public prefix list.",
  },
  {
    id: "wrangler-cache",
    title: "No Wrangler account cache committed",
    severity: "P1",
    why: "Account id and name must not live in git.",
  },
  {
    id: "single-lockfile",
    title: "Single package lockfile",
    severity: "P2",
    why: "Root + nested npm/pnpm locks make installs unreproducible.",
  },
  {
    id: "build-artifacts",
    title: "No compiled types/ JS in git",
    severity: "P2",
    why: "Committed .js next to .ts drifts from source.",
  },
  {
    id: "third-party-paths",
    title: "THIRD_PARTY paths resolve",
    severity: "P2",
    why: "Attribution files must point at source that still exists.",
  },
  {
    id: "license-identity",
    title: "LICENSE matches the project",
    severity: "P2",
    why: "Copyright year and name should name MuhanAI in 2026.",
  },
  {
    id: "docker-compose",
    title: "Docker Compose for Postgres",
    severity: "P2",
    why: "Schema docs call docker compose; the file must exist.",
  },
  {
    id: "ci-junit-path",
    title: "CI JUnit reporter path",
    severity: "P2",
    why: "dorny/test-reporter must read the workspace-relative junit file.",
  },
  {
    id: "platform-stubs",
    title: "Native packages marked as stubs",
    severity: "P2",
    why: "Empty optional binaries must not claim a working CLI.",
  },
  {
    id: "env-gitignore",
    title: ".env is gitignored",
    severity: "P1",
    why: "Secrets must never be commitable.",
  },
];
