import { createServerFn } from "@tanstack/react-start";
import type { ScanReport } from "./types";

export const runIntegrityScan = createServerFn({ method: "GET" }).handler(async (): Promise<ScanReport> => {
  const { loadSnapshot, resolveRepoRoot, runScan } = await import("./engine.server.ts");
  const root = resolveRepoRoot();
  if (root) return runScan(root);
  return loadSnapshot() ?? runScan();
});
