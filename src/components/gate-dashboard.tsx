import { useState } from "react";
import { Check, ChevronDown, Copy, Download, RefreshCw, Shield, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { copyFileContent, PACK_FILES, saveIntegrityZip } from "@/lib/integrity/download-pack";
import { runIntegrityScan } from "@/lib/integrity/scan";
import type { CheckResult, CheckStatus, ScanReport, Severity } from "@/lib/integrity/types";
import { cn } from "@/lib/utils";

const STATUS_TONE: Record<CheckStatus, "pass" | "fail" | "warn" | "skip"> = {
  pass: "pass",
  fail: "fail",
  warn: "warn",
  skip: "skip",
};

const SEV_TONE: Record<Severity, "p0" | "p1" | "p2"> = {
  P0: "p0",
  P1: "p1",
  P2: "p2",
};

type Filter = "all" | "fail" | Severity;

function scoreColor(score: number, failed: number) {
  if (failed > 0 && score < 70) return "text-danger";
  if (score >= 85) return "text-ok";
  if (score >= 70) return "text-warn";
  return "text-danger";
}

export function GateDashboard({ initial }: { initial: ScanReport }) {
  const [report, setReport] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [filter, setFilter] = useState<Filter>("all");
  const [openId, setOpenId] = useState<string | null>(
    initial.results.find((r) => r.status === "fail")?.id ?? null,
  );
  const [copied, setCopied] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saveNote, setSaveNote] = useState<string | null>(null);
  const [showPack, setShowPack] = useState(true);

  const visible = report.results.filter((r) => {
    if (filter === "all") return true;
    if (filter === "fail") return r.status === "fail";
    return r.severity === filter;
  });

  async function rescan() {
    setBusy(true);
    setError(null);
    try {
      const next = await runIntegrityScan();
      setReport(next);
      setOpenId(next.results.find((r) => r.status === "fail")?.id ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Scan failed");
    } finally {
      setBusy(false);
    }
  }

  async function downloadZip() {
    setSaving(true);
    setError(null);
    setSaveNote(null);
    try {
      const result = await saveIntegrityZip();
      setShowPack(true);
      if (result === "shared") setSaveNote("공유 시트로 보냈습니다. 파일로 저장하세요.");
      else if (result === "saved") setSaveNote("저장 창이 안 뜨면 아래 파일을 하나씩 복사하세요. 미리보기 iframe은 다운로드를 막을 수 있습니다.");
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      setError(err instanceof Error ? err.message : "ZIP 저장 실패");
      setShowPack(true);
    } finally {
      setSaving(false);
    }
  }

  async function copyOne(path: string, content: string) {
    await copyFileContent(content);
    setCopied(path);
    window.setTimeout(() => setCopied(null), 1600);
  }

  return (
    <div className="mx-auto flex min-h-dvh max-w-5xl flex-col gap-8 px-4 py-8 sm:px-6 sm:py-10">
      <header className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex items-start gap-4">
          <div className="mt-1 flex size-11 items-center justify-center rounded-xl border border-border bg-surface">
            <Shield className="size-5 text-accent" strokeWidth={1.6} />
          </div>
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.16em] text-subtle">koraussie7 / MuhanAI</p>
            <h1 className="mt-1 text-3xl font-semibold tracking-tight text-fg sm:text-4xl">Integrity Gate</h1>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted">
              Prisma 재생, 텔레메트리 상수, 인증 훅, 락파일, Wrangler 캐시, CI 경로를 자동 검사합니다.
            </p>
          </div>
        </div>
        <ScoreMeter score={report.score} failed={report.failed} />
      </header>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="통과" value={report.passed} />
        <Stat label="실패" value={report.failed} hot={report.failed > 0} />
        <Stat label="경고" value={report.warned} />
        <Stat label="파일" value={report.fileCount} />
      </section>

      <div className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div className="min-w-0 text-sm">
          <p className="font-mono text-xs text-subtle">
            {report.branch ?? "—"} · {report.commit ?? "no commit"}
          </p>
          <p className="mt-1 truncate text-muted" title={report.repoRoot}>
            {report.repoRoot}
          </p>
          <p className="mt-1 text-xs text-subtle tabular-nums">
            스캔 {new Date(report.scannedAt).toLocaleString("ko-KR")}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => void downloadZip()} disabled={saving} className="min-h-11">
            <Download className="size-4" />
            {saving ? "ZIP 만드는 중" : "ZIP 다운로드"}
          </Button>
          <Button variant="outline" onClick={() => void rescan()} disabled={busy} className="min-h-11">
            <RefreshCw className={cn("size-4", busy && "animate-spin")} />
            다시 스캔
          </Button>
        </div>
      </div>

      {saveNote ? <p className="text-sm text-muted">{saveNote}</p> : null}
      {error ? <p className="text-sm text-danger">{error}</p> : null}

      <section className="rounded-xl border border-border bg-surface">
        <button
          type="button"
          className="flex w-full items-center justify-between gap-3 px-4 py-4 text-left sm:px-5"
          onClick={() => setShowPack((v) => !v)}
          aria-expanded={showPack}
        >
          <div>
            <h2 className="text-base font-medium text-fg">팩 파일 {PACK_FILES.length}개</h2>
            <p className="mt-1 text-sm text-muted">미리보기에서 저장이 막히면 여기서 복사하세요.</p>
          </div>
          <ChevronDown className={cn("size-4 shrink-0 text-subtle transition-transform", showPack && "rotate-180")} />
        </button>
        {showPack ? (
          <ul className="border-t border-border px-4 py-3 sm:px-5">
            {PACK_FILES.map((file) => (
              <li key={file.path} className="flex items-center justify-between gap-3 border-b border-border py-3 last:border-b-0">
                <span className="min-w-0 truncate font-mono text-xs text-fg">{file.path}</span>
                <Button
                  variant="ghost"
                  size="sm"
                  className="shrink-0"
                  onClick={() => void copyOne(file.path, file.content)}
                >
                  {copied === file.path ? <Check className="size-4" /> : <Copy className="size-4" />}
                  {copied === file.path ? "복사됨" : "복사"}
                </Button>
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      <div className="flex flex-wrap gap-2">
        {(
          [
            ["all", "전체"],
            ["fail", "실패"],
            ["P0", "P0"],
            ["P1", "P1"],
            ["P2", "P2"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setFilter(id)}
            className={cn(
              "h-11 rounded-full border px-4 text-sm",
              filter === id
                ? "border-accent bg-accent text-accent-fg"
                : "border-border bg-transparent text-muted hover:text-fg",
            )}
          >
            {label}
          </button>
        ))}
      </div>

      <ul className="flex flex-col gap-3">
        {visible.map((check) => (
          <CheckRow
            key={check.id}
            check={check}
            open={openId === check.id}
            onToggle={() => setOpenId(openId === check.id ? null : check.id)}
          />
        ))}
      </ul>

      {visible.length === 0 ? (
        <p className="py-12 text-center text-sm text-muted">이 필터에 해당하는 검사가 없습니다.</p>
      ) : null}

      <footer className="border-t border-border pt-6 text-xs leading-relaxed text-subtle">
        채팅의 파일 카드가 가장 확실한 저장 경로입니다. 미리보기 iframe은 OS 다운로드를 차단할 수 있습니다.
      </footer>
    </div>
  );
}

function ScoreMeter({ score, failed }: { score: number; failed: number }) {
  const deg = Math.round((score / 100) * 360);
  return (
    <div className="flex items-center gap-4 self-start sm:self-auto">
      <div
        className="size-20 rounded-full p-[3px]"
        style={{
          background: `conic-gradient(var(--color-accent) ${deg}deg, var(--color-elevated) 0)`,
        }}
        aria-hidden
      >
        <div className="flex size-full items-center justify-center rounded-full bg-bg">
          <span className={cn("text-xl font-semibold tabular-nums", scoreColor(score, failed))}>{score}</span>
        </div>
      </div>
      <div>
        <p className="text-xs uppercase tracking-[0.14em] text-subtle">Score</p>
        <p className="text-sm text-muted">가중 P0×12 · P1×6 · P2×3</p>
      </div>
    </div>
  );
}

function Stat({ label, value, hot }: { label: string; value: number; hot?: boolean }) {
  return (
    <div className="rounded-xl border border-border bg-surface px-4 py-4">
      <p className="text-xs uppercase tracking-[0.14em] text-subtle">{label}</p>
      <p className={cn("mt-1 text-2xl font-semibold tabular-nums", hot ? "text-danger" : "text-fg")}>{value}</p>
    </div>
  );
}

function CheckRow({
  check,
  open,
  onToggle,
}: {
  check: CheckResult;
  open: boolean;
  onToggle: () => void;
}) {
  return (
    <li className="rounded-xl border border-border bg-surface">
      <button
        type="button"
        onClick={onToggle}
        className="flex w-full items-start gap-3 px-4 py-4 text-left sm:px-5"
        aria-expanded={open}
      >
        <StatusMark status={check.status} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={SEV_TONE[check.severity]}>{check.severity}</Badge>
            <Badge tone={STATUS_TONE[check.status]}>{check.status}</Badge>
            <span className="font-mono text-[11px] text-subtle">{check.id}</span>
          </div>
          <h2 className="mt-2 text-base font-medium text-fg">{check.title}</h2>
          <p className="mt-1 text-sm text-muted">{check.summary}</p>
        </div>
        <ChevronDown className={cn("mt-1 size-4 shrink-0 text-subtle transition-transform", open && "rotate-180")} />
      </button>
      {open ? (
        <div className="space-y-3 border-t border-border px-4 py-4 text-sm sm:px-5">
          <p className="leading-relaxed text-muted">{check.detail}</p>
          {check.evidence.length > 0 ? (
            <ul className="space-y-1.5 font-mono text-xs text-subtle">
              {check.evidence.map((ev) => (
                <li key={ev.path + (ev.excerpt ?? "")} className="break-all">
                  <span className="text-fg">{ev.path}</span>
                  {ev.excerpt ? <span className="text-subtle"> — {ev.excerpt}</span> : null}
                </li>
              ))}
            </ul>
          ) : null}
          <p className="text-fg">
            <span className="text-subtle">Fix · </span>
            {check.fix}
          </p>
        </div>
      ) : null}
    </li>
  );
}

function StatusMark({ status }: { status: CheckStatus }) {
  if (status === "pass") {
    return (
      <span className="mt-0.5 flex size-6 items-center justify-center rounded-full bg-ok/15 text-ok">
        <Check className="size-3.5" />
      </span>
    );
  }
  if (status === "fail") {
    return (
      <span className="mt-0.5 flex size-6 items-center justify-center rounded-full bg-danger/15 text-danger">
        <X className="size-3.5" />
      </span>
    );
  }
  return <span className="mt-0.5 size-6 rounded-full border border-border" />;
}
