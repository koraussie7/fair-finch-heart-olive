#!/usr/bin/env node
/**
 * CLI wrapper around the MuhanAI integrity engine.
 * Usage: node --experimental-strip-types scripts/integrity-check.mjs [repo]
 * Exit 1 if any P0/P1 check failed.
 */
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { runScan } from "../src/lib/integrity/engine.server.ts";

const repo = process.argv[2];
const report = runScan(repo);
const snapshotPath = join(dirname(fileURLToPath(import.meta.url)), "..", "src", "data", "scan-snapshot.json");

try {
  writeFileSync(snapshotPath, `${JSON.stringify(report, null, 2)}\n`);
} catch {
  /* snapshot is optional when run from CI against another checkout */
}

const fails = report.results.filter((r) => r.status === "fail");
const p0 = fails.filter((r) => r.severity === "P0");
console.log(
  `integrity ${report.score}/100  pass=${report.passed} fail=${report.failed} warn=${report.warned} skip=${report.skipped}`,
);
console.log(`repo ${report.repoRoot} ${report.branch ?? ""} ${report.commit ?? ""}`.trim());
for (const r of report.results) {
  const mark = r.status === "pass" ? "PASS" : r.status === "fail" ? "FAIL" : r.status === "warn" ? "WARN" : "SKIP";
  console.log(`  [${r.severity}] ${mark}  ${r.id}  ${r.summary}`);
}

if (p0.length || fails.some((r) => r.severity === "P1")) {
  process.exitCode = 1;
}
