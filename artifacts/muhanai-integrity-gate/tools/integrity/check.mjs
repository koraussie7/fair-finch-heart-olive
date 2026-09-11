#!/usr/bin/env node
/**
 * Usage (from MuhanAI repo root):
 *   node --experimental-strip-types tools/integrity/check.mjs .
 * Exit 1 if any P0 or P1 check failed.
 */
import { runScan } from "./engine.server.ts";

const repo = process.argv[2];
const report = runScan(repo);
const fails = report.results.filter((r) => r.status === "fail");
const blocking = fails.filter((r) => r.severity === "P0" || r.severity === "P1");

console.log(
  `integrity ${report.score}/100  pass=${report.passed} fail=${report.failed} warn=${report.warned} skip=${report.skipped}`,
);
console.log(`repo ${report.repoRoot} ${report.branch ?? ""} ${report.commit ?? ""}`.trim());
for (const r of report.results) {
  const mark =
    r.status === "pass" ? "PASS" : r.status === "fail" ? "FAIL" : r.status === "warn" ? "WARN" : "SKIP";
  console.log(`  [${r.severity}] ${mark}  ${r.id}  ${r.summary}`);
}

if (blocking.length) process.exitCode = 1;
