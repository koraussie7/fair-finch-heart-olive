import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { runScan } from "./engine.server.ts";

function fixture(layout: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), "integrity-"));
  mkdirSync(join(root, ".git"));
  for (const [rel, body] of Object.entries(layout)) {
    const full = join(root, rel);
    mkdirSync(join(full, ".."), { recursive: true });
    writeFileSync(full, body);
  }
  return root;
}

const MESH = "packaging/npm/token-free-gateway/agentmesh";

describe("integrity engine", () => {
  it("fails ALTER-before-CREATE User migrations", () => {
    const root = fixture({
      [`${MESH}/prisma/migrations/20230907000000_add_password_hash/migration.sql`]:
        'ALTER TABLE "User" ADD COLUMN "passwordHash" TEXT;',
      [`${MESH}/prisma/migrations/20260906000000_init_pgvector/migration.sql`]:
        'CREATE TABLE "User" (\n    "id" TEXT NOT NULL\n);',
      ".gitignore": ".env\n",
    });
    const report = runScan(root);
    const order = report.results.find((r) => r.id === "prisma-order");
    assert.equal(order?.status, "fail");
  });

  it("passes when passwordHash lives on the CREATE TABLE", () => {
    const root = fixture({
      [`${MESH}/prisma/schema.prisma`]: "model User { passwordHash String? }",
      [`${MESH}/prisma/migrations/20260906000000_init/migration.sql`]:
        'CREATE TABLE "User" (\n    "passwordHash" TEXT\n);',
      ".gitignore": ".env\n",
    });
    const report = runScan(root);
    const col = report.results.find((r) => r.id === "prisma-password-hash");
    const order = report.results.find((r) => r.id === "prisma-order");
    assert.equal(col?.status, "pass");
    assert.equal(order?.status, "pass");
  });

  it("fails hardcoded 12,482 in dashboard sources", () => {
    const root = fixture({
      "apps/web/src/components/Sidebar.tsx": "P2P Mesh: 12,482 Nodes",
      ".gitignore": ".env\n",
    });
    const report = runScan(root);
    const peer = report.results.find((r) => r.id === "peer-count-constant");
    assert.equal(peer?.status, "fail");
    assert.ok((peer?.evidence.length ?? 0) >= 1);
  });

  it("fails public computer-use prefix", () => {
    const root = fixture({
      [`${MESH}/services/api/src/server.ts`]: `
        const PUBLIC_PATH_PREFIXES = ["/api/pulse", "/api/computer-use"];
        if (!validApiKey || apiKey !== validApiKey) {
          reply.code(401).send({ error: "no" });
        }
      `,
      ".gitignore": ".env\n",
    });
    const report = runScan(root);
    assert.equal(report.results.find((r) => r.id === "public-surface")?.status, "fail");
    assert.equal(report.results.find((r) => r.id === "auth-hook-return")?.status, "fail");
    assert.equal(report.results.find((r) => r.id === "timing-safe-key")?.status, "fail");
  });
});
