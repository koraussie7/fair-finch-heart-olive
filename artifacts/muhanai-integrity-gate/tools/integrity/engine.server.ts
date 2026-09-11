import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { CHECK_CATALOG } from "./catalog.ts";
import type { CheckEvidence, CheckResult, CheckStatus, ScanReport, Severity } from "./types.ts";
import { SEVERITY_WEIGHT } from "./types.ts";

const AGENTMESH = join("packaging", "npm", "token-free-gateway", "agentmesh");
const PEER_COUNT_RE = /12[,\s]?482/;
const PEER_ALLOW = /(DEMO_PEER_COUNT|peer-count-constant|illustrative demo)/i;

export function defaultRepoCandidates(): string[] {
  const env = process.env.MUHANAI_REPO;
  return [
    ...(env ? [env] : []),
    process.cwd(),
    join(process.cwd(), ".cache", "muhanai"),
    "/tmp/muhanai2",
    "/tmp/muhanai",
  ];
}

export function resolveRepoRoot(explicit?: string): string | null {
  if (explicit && existsSync(join(explicit, ".git"))) return explicit;
  for (const c of defaultRepoCandidates()) {
    if (c && existsSync(join(c, ".git"))) return c;
    if (c && existsSync(join(c, "packaging", "npm", "token-free-gateway", "agentmesh"))) {
      return c;
    }
  }
  return null;
}

export function loadSnapshot(): ScanReport | null {
  const snap = join(process.cwd(), "src", "data", "scan-snapshot.json");
  if (!existsSync(snap)) return null;
  try {
    return JSON.parse(readFileSync(snap, "utf8")) as ScanReport;
  } catch {
    return null;
  }
}

function git(repo: string, args: string[]): string {
  return execFileSync("git", ["-C", repo, ...args], {
    encoding: "utf8",
    timeout: 20_000,
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
}

function listTracked(repo: string): string[] {
  try {
    const out = git(repo, ["ls-files"]);
    return out ? out.split("\n").filter(Boolean) : [];
  } catch {
    return walkFiles(repo, repo);
  }
}

function walkFiles(root: string, dir: string, acc: string[] = []): string[] {
  let entries: string[] = [];
  try {
    entries = readdirSync(dir);
  } catch {
    return acc;
  }
  for (const name of entries) {
    if (name === ".git" || name === "node_modules" || name === "dist") continue;
    const full = join(dir, name);
    let st;
    try {
      st = statSync(full);
    } catch {
      continue;
    }
    if (st.isDirectory()) walkFiles(root, full, acc);
    else acc.push(relative(root, full).split(sep).join("/"));
  }
  return acc;
}

function read(repo: string, rel: string): string | null {
  try {
    return readFileSync(join(repo, rel), "utf8");
  } catch {
    return null;
  }
}

function result(
  id: string,
  status: CheckStatus,
  summary: string,
  detail: string,
  evidence: CheckEvidence[],
  fix: string,
): CheckResult {
  const meta = CHECK_CATALOG.find((c) => c.id === id);
  return {
    id,
    title: meta?.title ?? id,
    severity: (meta?.severity ?? "P2") as Severity,
    status,
    summary,
    detail,
    evidence,
    fix,
  };
}

function grepFiles(
  repo: string,
  files: string[],
  test: (rel: string, body: string) => boolean,
): CheckEvidence[] {
  const hits: CheckEvidence[] = [];
  for (const rel of files) {
    const body = read(repo, rel);
    if (body == null) continue;
    if (!test(rel, body)) continue;
    const line = body.split("\n").find((l) => test(rel, l));
    hits.push({ path: rel, excerpt: line?.trim().slice(0, 180) });
    if (hits.length >= 12) break;
  }
  return hits;
}

function prismaOrder(repo: string): CheckResult {
  const dir = join(repo, AGENTMESH, "prisma", "migrations");
  if (!existsSync(dir)) {
    return result(
      "prisma-order",
      "skip",
      "No prisma/migrations directory",
      "AgentMesh migrations folder was not found.",
      [],
      "Add prisma/migrations under the agentmesh workspace.",
    );
  }
  const folders = readdirSync(dir)
    .filter((n) => /^\d{14}_/.test(n))
    .sort();
  let createStamp: string | null = null;
  let alterStamp: string | null = null;
  const evidence: CheckEvidence[] = [];
  for (const folder of folders) {
    const sqlPath = join("packaging/npm/token-free-gateway/agentmesh/prisma/migrations", folder, "migration.sql");
    const sql = read(repo, sqlPath) ?? "";
    if (!createStamp && /CREATE TABLE\s+"User"/i.test(sql)) createStamp = folder.slice(0, 14);
    if (!alterStamp && /ALTER TABLE\s+"User"/i.test(sql) && /ADD COLUMN/i.test(sql)) {
      alterStamp = folder.slice(0, 14);
    }
    evidence.push({ path: sqlPath, excerpt: folder });
  }
  if (alterStamp && createStamp && alterStamp < createStamp) {
    return result(
      "prisma-order",
      "fail",
      `ALTER User (${alterStamp}) runs before CREATE User (${createStamp})`,
      "Prisma applies folders in timestamp order. A 2023 ALTER against a 2026 CREATE fails on empty databases.",
      evidence,
      "Rename the ALTER folder so its timestamp is after init, or fold the column into the CREATE TABLE.",
    );
  }
  return result(
    "prisma-order",
    "pass",
    folders.length ? `${folders.length} migrations replay in order` : "No timestamped migrations",
    createStamp
      ? `CREATE User at ${createStamp}${alterStamp ? `; ALTER at ${alterStamp}` : ""}.`
      : "No User CREATE/ALTER pair found.",
    evidence.slice(0, 6),
    "Keep new migrations strictly after the latest timestamp.",
  );
}

function prismaPasswordHash(repo: string): CheckResult {
  const schema = read(repo, `${AGENTMESH}/prisma/schema.prisma`) ?? "";
  if (!schema) {
    return result("prisma-password-hash", "skip", "schema.prisma missing", "", [], "Add prisma/schema.prisma.");
  }
  const wants = /passwordHash/.test(schema);
  if (!wants) {
    return result(
      "prisma-password-hash",
      "skip",
      "Schema has no passwordHash",
      "Nothing to enforce.",
      [],
      "No action.",
    );
  }
  const dir = join(repo, AGENTMESH, "prisma", "migrations");
  let found = false;
  const evidence: CheckEvidence[] = [];
  if (existsSync(dir)) {
    for (const folder of readdirSync(dir)) {
      const rel = `${AGENTMESH}/prisma/migrations/${folder}/migration.sql`.split(sep).join("/");
      const sql = read(repo, rel) ?? "";
      if (/passwordHash/.test(sql)) {
        found = true;
        evidence.push({ path: rel, excerpt: sql.split("\n").find((l) => l.includes("passwordHash"))?.trim() });
      }
    }
  }
  if (!found) {
    return result(
      "prisma-password-hash",
      "fail",
      "schema has passwordHash but no migration does",
      "Fresh migrate will drift from schema.prisma.",
      [{ path: `${AGENTMESH}/prisma/schema.prisma` }],
      "Add passwordHash to the init CREATE TABLE or a later ALTER.",
    );
  }
  return result(
    "prisma-password-hash",
    "pass",
    "passwordHash appears in migration SQL",
    "Schema and history agree on the column.",
    evidence,
    "Keep new columns in a dated migration.",
  );
}

function peerCount(repo: string, files: string[]): CheckResult {
  const scan = files.filter((f) => /\.(ts|tsx|js|md)$/.test(f) && !f.includes("node_modules"));
  const hits: CheckEvidence[] = [];
  for (const rel of scan) {
    const body = read(repo, rel);
    if (body == null || !PEER_COUNT_RE.test(body)) continue;
    if (PEER_ALLOW.test(body) && /mesh-stats|integrity/.test(rel)) continue;
    const line = body.split("\n").find((l) => PEER_COUNT_RE.test(l));
    hits.push({ path: rel, excerpt: line?.trim().slice(0, 180) });
  }
  if (hits.length) {
    return result(
      "peer-count-constant",
      "fail",
      `${hits.length} files hardcode 12,482`,
      "README and dashboard still present a seed integer as live mesh size.",
      hits.slice(0, 10),
      "Route the number through one helper that labels demo data, or replace with pulse.agentsOnline.",
    );
  }
  return result(
    "peer-count-constant",
    "pass",
    "No raw 12,482 literals",
    "Telemetry is not using the banned seed.",
    [],
    "Keep the grep in CI.",
  );
}

function demoFlagUi(repo: string, files: string[]): CheckResult {
  const apiHits = grepFiles(
    repo,
    files.filter((f) => /services\/api|deploy\//.test(f) && /\.ts$/.test(f)),
    (_r, b) => /_demo\s*:\s*true/.test(b),
  );
  const uiHits = grepFiles(
    repo,
    files.filter((f) => /apps\/web\//.test(f) && /\.(ts|tsx)$/.test(f)),
    (_r, b) => /_demo/.test(b),
  );
  if (apiHits.length && uiHits.length === 0) {
    return result(
      "demo-flag-ui",
      "fail",
      "API sets _demo: true but the web app never reads it",
      "Fake telemetry is tagged in JSON and still rendered as live in the console.",
      apiHits,
      "Read snapshot._demo in Sidebar, Dashboard, and pulse widgets; show a DEMO badge.",
    );
  }
  if (!apiHits.length) {
    return result(
      "demo-flag-ui",
      "warn",
      "No _demo: true markers in API",
      "Either live data is wired, or fake payloads are unlabeled.",
      [],
      "Tag in-memory stores with _demo: true until they hit Prisma.",
    );
  }
  return result(
    "demo-flag-ui",
    "pass",
    "Web app references _demo",
    "Demo payloads can be labeled in the UI.",
    uiHits.slice(0, 6),
    "Keep the badge on every demo surface.",
  );
}

function apiOrigin(repo: string): CheckResult {
  const rel = `${AGENTMESH}/wrangler.toml`;
  const body = read(repo, rel) ?? "";
  if (!body) {
    return result("api-origin", "skip", "wrangler.toml missing", "", [], "Add wrangler.toml.");
  }
  const assigned = /^\s*API_ORIGIN\s*=\s*"([^"]+)"/m.exec(body);
  if (assigned && /api\.muhanai\.com/.test(assigned[1])) {
    return result(
      "api-origin",
      "fail",
      `API_ORIGIN points at ${assigned[1]}`,
      "That origin returned HTTP 522. The worker should not proxy into a dead host.",
      [{ path: rel, excerpt: assigned[0] }],
      "Leave API_ORIGIN unset until the origin is healthy, or point it at a live URL.",
    );
  }
  if (/api\.muhanai\.com/.test(body) && /intentionally left unset|NOTE: API_ORIGIN/i.test(body)) {
    return result(
      "api-origin",
      "pass",
      "Dead origin documented and unset",
      "Comment mentions api.muhanai.com but no [vars] assignment.",
      [{ path: rel, excerpt: body.split("\n").find((l) => /API_ORIGIN/.test(l))?.trim() }],
      "Set the var only after the API is deployed.",
    );
  }
  return result(
    "api-origin",
    assigned ? "warn" : "pass",
    assigned ? `API_ORIGIN=${assigned[1]}` : "No API_ORIGIN assignment",
    assigned ? "Confirm this host answers before deploy." : "Worker will not proxy /api to a 522 origin.",
    [{ path: rel }],
    "Keep the origin empty or health-checked.",
  );
}

function authHookReturn(repo: string, files: string[]): CheckResult {
  const candidates = files.filter((f) => /services\/api\/src\/server\.ts$/.test(f));
  const rel = candidates[0] ?? `${AGENTMESH}/services/api/src/server.ts`;
  const body = read(repo, rel) ?? "";
  if (!body) {
    return result("auth-hook-return", "skip", "server.ts missing", "", [], "Add the Fastify app entry.");
  }
  const hasSend = /reply\.code\(401\)\.send/.test(body);
  const hasReturn = /return reply\.code\(401\)/.test(body);
  if (hasSend && !hasReturn) {
    return result(
      "auth-hook-return",
      "fail",
      "401 is sent without return",
      "Fastify onRequest continues to the route handler unless the hook returns.",
      [{ path: rel, excerpt: body.split("\n").find((l) => l.includes("code(401)"))?.trim() }],
      "Use `return reply.code(401).send(...)`.",
    );
  }
  if (!hasSend) {
    return result(
      "auth-hook-return",
      "warn",
      "No 401 send in server.ts",
      "Auth gate may live elsewhere.",
      [{ path: rel }],
      "Keep a fail-closed onRequest hook.",
    );
  }
  return result(
    "auth-hook-return",
    "pass",
    "401 path returns",
    "onRequest stops the lifecycle after rejection.",
    [{ path: rel, excerpt: body.split("\n").find((l) => l.includes("return reply.code(401)"))?.trim() }],
    "Keep return on every send() in hooks.",
  );
}

function timingSafe(repo: string): CheckResult {
  const rel = `${AGENTMESH}/services/api/src/server.ts`;
  const body = read(repo, rel) ?? "";
  if (!body) return result("timing-safe-key", "skip", "server.ts missing", "", [], "");
  const uses =
    /timingSafeEqual/.test(body) &&
    (/apiKey/.test(body) || /API_KEY/.test(body) || /x-api-key/.test(body));
  const naive = /apiKey\s*!==\s*validApiKey|validApiKey\s*!==\s*apiKey/.test(body);
  if (naive && !uses) {
    return result(
      "timing-safe-key",
      "fail",
      "API key compared with !==",
      "Use crypto.timingSafeEqual (or an equivalent constant-time helper).",
      [{ path: rel, excerpt: body.split("\n").find((l) => /!==/.test(l) && /apiKey/i.test(l))?.trim() }],
      "Compare HMAC/API keys with timingSafeEqual after length check.",
    );
  }
  if (!uses) {
    return result(
      "timing-safe-key",
      "warn",
      "No timingSafeEqual in the API gate",
      "Could not prove constant-time comparison.",
      [{ path: rel }],
      "Add timingSafeEqual around x-api-key.",
    );
  }
  return result(
    "timing-safe-key",
    "pass",
    "timingSafeEqual is used",
    "API key path is constant-time.",
    [{ path: rel, excerpt: "timingSafeEqual" }],
    "Keep length check + XOR/timingSafeEqual.",
  );
}

function publicSurface(repo: string): CheckResult {
  const rel = `${AGENTMESH}/services/api/src/server.ts`;
  const body = read(repo, rel) ?? "";
  if (!body) return result("public-surface", "skip", "server.ts missing", "", [], "");
  const block = /PUBLIC_PATH_PREFIXES\s*=\s*\[([\s\S]*?)\]/.exec(body);
  const listed = block ? block[1] : body;
  const banned = ["/api/computer-use", "/api/llm", "/api/quorum"].filter((p) => listed.includes(p));
  if (banned.length) {
    return result(
      "public-surface",
      "fail",
      `Public prefixes include ${banned.join(", ")}`,
      "These endpoints spend server-side E2B or upstream quota.",
      [{ path: rel, excerpt: banned.join(", ") }],
      "Drop them from PUBLIC_PATH_PREFIXES so the API key hook applies.",
    );
  }
  return result(
    "public-surface",
    "pass",
    "Quota routes are not public",
    "computer-use, llm, and quorum require the API key hook.",
    [{ path: rel }],
    "Review PUBLIC_PATH_PREFIXES when adding routes.",
  );
}

function wranglerCache(files: string[]): CheckResult {
  const hits = files.filter((f) => f.includes(".wrangler/") || /wrangler-account\.json$/.test(f));
  if (hits.length) {
    return result(
      "wrangler-cache",
      "fail",
      `${hits.length} Wrangler cache files are tracked`,
      "Cloudflare account metadata must not be in git.",
      hits.slice(0, 8).map((path) => ({ path })),
      "git rm --cached the files and ignore .wrangler/.",
    );
  }
  return result(
    "wrangler-cache",
    "pass",
    "No Wrangler account cache in git",
    ".wrangler/cache is untracked.",
    [],
    "Keep .wrangler/ in gitignore.",
  );
}

function lockfiles(files: string[]): CheckResult {
  const locks = files.filter(
    (f) =>
      /(^|\/)pnpm-lock\.yaml$/.test(f) ||
      /(^|\/)package-lock\.json$/.test(f) ||
      /(^|\/)yarn\.lock$/.test(f),
  );
  if (locks.length > 1) {
    return result(
      "single-lockfile",
      "fail",
      `${locks.length} lockfiles tracked`,
      "Nested npm and pnpm locks fork the install graph.",
      locks.map((path) => ({ path })),
      "Keep one pnpm-lock.yaml at the real workspace root; delete the others.",
    );
  }
  return result(
    "single-lockfile",
    locks.length === 1 ? "pass" : "warn",
    locks.length === 1 ? `Single lockfile: ${locks[0]}` : "No lockfile tracked",
    locks.length === 1 ? "Installs can be frozen." : "CI cannot --frozen-lockfile.",
    locks.map((path) => ({ path })),
    "Commit the workspace lockfile.",
  );
}

function buildArtifacts(files: string[]): CheckResult {
  const hits = files.filter((f) => /packages\/[^/]+\/types\/.+\.js$/.test(f) || /packages\/[^/]+\/types\/.+\.js\.map$/.test(f));
  if (hits.length) {
    return result(
      "build-artifacts",
      "fail",
      `${hits.length} compiled type JS files tracked`,
      "Generated JS next to TS will drift.",
      hits.slice(0, 8).map((path) => ({ path })),
      "gitignore packages/*/types and stop committing tsc emit.",
    );
  }
  return result(
    "build-artifacts",
    "pass",
    "No packages/*/types JS in git",
    "Build output is not versioned.",
    [],
    "Keep emit out of the index.",
  );
}

function thirdParty(repo: string, files: string[]): CheckResult {
  const doc = files.find((f) => /THIRD_PARTY_LICENSES/.test(f));
  if (!doc) {
    return result(
      "third-party-paths",
      "fail",
      "THIRD_PARTY_LICENSES missing",
      "Ported folklore / crypto code needs attribution.",
      [],
      "Add THIRD_PARTY_LICENSES.md with source paths that exist.",
    );
  }
  const body = read(repo, doc) ?? "";
  const pathHits = [...body.matchAll(/`([^`]+\/[^`]+)`/g)].map((m) => m[1]);
  const missing = pathHits.filter((p) => {
    if (!p.includes("/") || p.startsWith("http")) return false;
    const roots = [join(repo, p), join(repo, AGENTMESH, p), join(repo, doc.replace(/[^/]+$/, ""), p)];
    return !roots.some((c) => existsSync(c));
  });
  if (missing.length) {
    return result(
      "third-party-paths",
      "fail",
      `${missing.length} attributed paths do not exist`,
      "The license map points at deleted build artifacts or wrong roots.",
      missing.slice(0, 8).map((path) => ({ path })),
      "Point at src/ files (e.g. packages/p2p/src/transport.ts), not types/*.js.",
    );
  }
  return result(
    "third-party-paths",
    "pass",
    "Attribution file present and paths resolve",
    doc,
    [{ path: doc }],
    "Update paths when files move.",
  );
}

function licenseIdentity(repo: string): CheckResult {
  const body = read(repo, "LICENSE") ?? "";
  if (!body) return result("license-identity", "fail", "LICENSE missing", "", [], "Add MIT LICENSE.");
  const mentionsProject = /MuhanAI|무한AI/i.test(body);
  const year2026 = /2026/.test(body);
  const stale = /Token-Free Gateway Contributors/.test(body) && !mentionsProject;
  if (stale || !year2026) {
    return result(
      "license-identity",
      "fail",
      stale ? "LICENSE still names Token-Free Gateway only" : "LICENSE year is not 2026",
      body.split("\n").slice(0, 4).join(" ").trim(),
      [{ path: "LICENSE", excerpt: body.split("\n")[2] }],
      "Copyright (c) 2026 Brian Y / MuhanAI contributors.",
    );
  }
  return result(
    "license-identity",
    "pass",
    "LICENSE names the current project",
    "Copyright line is current.",
    [{ path: "LICENSE" }],
    "Keep the year range updated.",
  );
}

function dockerCompose(repo: string, files: string[]): CheckResult {
  const hit = files.find((f) => /docker-compose\.ya?ml$/.test(f)) || existsSync(join(repo, "docker-compose.yml"));
  const schemaMentions = /docker compose/i.test(read(repo, `${AGENTMESH}/prisma/schema.prisma`) ?? "");
  if (!hit && schemaMentions) {
    return result(
      "docker-compose",
      "fail",
      "Docs call docker compose but no compose file exists",
      "schema.prisma bootstrap cannot be followed.",
      [{ path: `${AGENTMESH}/prisma/schema.prisma` }],
      "Add docker-compose.yml with pgvector/pgvector:pg16.",
    );
  }
  if (!hit) {
    return result(
      "docker-compose",
      "warn",
      "No Docker Compose file",
      "Local Postgres is undocumented.",
      [],
      "Add a pgvector compose file.",
    );
  }
  return result(
    "docker-compose",
    "pass",
    "Compose file present",
    String(hit),
    [{ path: String(hit) }],
    "Keep pgvector in the service image.",
  );
}

function ciJunit(repo: string, files: string[]): CheckResult {
  const rel = files.find((f) => /\.github\/workflows\/.+\.ya?ml$/.test(f));
  if (!rel) {
    return result("ci-junit-path", "skip", "No GitHub workflow", "", [], "Add .github/workflows/ci.yml.");
  }
  const body = read(repo, rel) ?? "";
  const usesDorny = /dorny\/test-reporter/.test(body);
  if (!usesDorny) {
    return result("ci-junit-path", "skip", "No dorny test-reporter", rel, [{ path: rel }], "Optional.");
  }
  const pathLine = body.split("\n").find((l) => /path:\s*junit\.xml/.test(l));
  const workingDir = /working-directory:\s*packaging\/npm\/token-free-gateway\/agentmesh/.test(body);
  if (pathLine && workingDir && /path:\s*junit\.xml\s*$/.test(pathLine)) {
    return result(
      "ci-junit-path",
      "fail",
      "JUnit reporter looks at repo-root junit.xml",
      "defaults.run.working-directory does not apply to action inputs. Tests write agentmesh/junit.xml.",
      [{ path: rel, excerpt: pathLine.trim() }],
      "Set path: packaging/npm/token-free-gateway/agentmesh/junit.xml",
    );
  }
  if (/agentmesh\/junit\.xml/.test(body)) {
    return result(
      "ci-junit-path",
      "pass",
      "Reporter path includes agentmesh",
      rel,
      [{ path: rel }],
      "Keep the path in sync if the workspace moves.",
    );
  }
  return result(
    "ci-junit-path",
    "warn",
    "Could not prove reporter path",
    rel,
    [{ path: rel }],
    "Use a workspace-relative junit.xml path.",
  );
}

function platformStubs(repo: string, files: string[]): CheckResult {
  const pkgs = files.filter((f) => /packaging\/npm\/(darwin|linux|win32)[^/]*\/package\.json$/.test(f));
  if (!pkgs.length) {
    return result("platform-stubs", "skip", "No platform packages", "", [], "");
  }
  const bad: CheckEvidence[] = [];
  for (const rel of pkgs) {
    const body = read(repo, rel) ?? "";
    const hasBinField = /"bin"\s*:/.test(body);
    const dir = rel.replace(/\/package\.json$/, "");
    const hasBinary =
      existsSync(join(repo, dir, "bin")) || files.some((f) => f.startsWith(`${dir}/bin/`));
    const markedStub = /not yet published|stub/i.test(body);
    if ((hasBinField || !markedStub) && !hasBinary) {
      bad.push({ path: rel, excerpt: hasBinField ? "bin field without files" : "not marked stub" });
    }
  }
  if (bad.length) {
    return result(
      "platform-stubs",
      "fail",
      `${bad.length} platform packages claim a missing binary`,
      "Optional deps would spawn a file that does not exist.",
      bad,
      "Drop the bin field and mark the package unpublished/stub until binaries ship.",
    );
  }
  return result(
    "platform-stubs",
    "pass",
    "Platform packages are honest stubs",
    `${pkgs.length} manifests checked.`,
    pkgs.slice(0, 4).map((path) => ({ path })),
    "Publish binaries before restoring the bin field.",
  );
}

function envGitignore(repo: string): CheckResult {
  const gi = read(repo, ".gitignore") ?? "";
  if (!gi) return result("env-gitignore", "fail", ".gitignore missing", "", [], "Ignore .env");
  if (/(^|\/)\.env(\s|$)/m.test(gi) || gi.includes(".env")) {
    return result(
      "env-gitignore",
      "pass",
      ".env is ignored",
      "dotenv files will not be committed.",
      [{ path: ".gitignore" }],
      "Keep .env.example committed instead.",
    );
  }
  return result(
    "env-gitignore",
    "fail",
    ".env is not gitignored",
    "Secrets can land on the default branch.",
    [{ path: ".gitignore" }],
    "Add .env and .env.* (except .env.example) to .gitignore.",
  );
}

export function runScan(repoRoot?: string): ScanReport {
  const repo = resolveRepoRoot(repoRoot);
  if (!repo) {
    return {
      scannedAt: new Date().toISOString(),
      repoRoot: repoRoot ?? "(missing)",
      fileCount: 0,
      results: CHECK_CATALOG.map((c) =>
        result(c.id, "skip", "Repository not found", "Clone koraussie7/MuhanAI and set MUHANAI_REPO.", [], "git clone the target repo."),
      ),
      score: 0,
      passed: 0,
      failed: 0,
      warned: 0,
      skipped: CHECK_CATALOG.length,
    };
  }
  const files = listTracked(repo);
  const results: CheckResult[] = [
    prismaOrder(repo),
    prismaPasswordHash(repo),
    peerCount(repo, files),
    demoFlagUi(repo, files),
    apiOrigin(repo),
    authHookReturn(repo, files),
    timingSafe(repo),
    publicSurface(repo),
    wranglerCache(files),
    lockfiles(files),
    buildArtifacts(files),
    thirdParty(repo, files),
    licenseIdentity(repo),
    dockerCompose(repo, files),
    ciJunit(repo, files),
    platformStubs(repo, files),
    envGitignore(repo),
  ];

  let passed = 0;
  let failed = 0;
  let warned = 0;
  let skipped = 0;
  let earned = 0;
  let max = 0;
  for (const r of results) {
    const w = SEVERITY_WEIGHT[r.severity];
    if (r.status !== "skip") max += w;
    if (r.status === "pass") {
      passed += 1;
      earned += w;
    } else if (r.status === "fail") failed += 1;
    else if (r.status === "warn") {
      warned += 1;
      earned += w / 2;
    } else skipped += 1;
  }
  const score = max === 0 ? 0 : Math.round((earned / max) * 100);

  let commit: string | undefined;
  let branch: string | undefined;
  try {
    commit = git(repo, ["rev-parse", "--short", "HEAD"]);
    branch = git(repo, ["rev-parse", "--abbrev-ref", "HEAD"]);
  } catch {
    /* bare snapshot */
  }

  return {
    scannedAt: new Date().toISOString(),
    repoRoot: repo,
    commit,
    branch,
    fileCount: files.length,
    results,
    score,
    passed,
    failed,
    warned,
    skipped,
  };
}
