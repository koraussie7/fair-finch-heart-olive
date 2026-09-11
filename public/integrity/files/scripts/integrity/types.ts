export type Severity = "P0" | "P1" | "P2";
export type CheckStatus = "pass" | "fail" | "warn" | "skip";

export interface CheckEvidence {
  path: string;
  excerpt?: string;
}

export interface CheckResult {
  id: string;
  title: string;
  severity: Severity;
  status: CheckStatus;
  summary: string;
  detail: string;
  evidence: CheckEvidence[];
  fix: string;
}

export interface ScanReport {
  scannedAt: string;
  repoRoot: string;
  commit?: string;
  branch?: string;
  fileCount: number;
  results: CheckResult[];
  score: number;
  passed: number;
  failed: number;
  warned: number;
  skipped: number;
}

export const SEVERITY_WEIGHT: Record<Severity, number> = {
  P0: 12,
  P1: 6,
  P2: 3,
};
