import { createFileRoute } from "@tanstack/react-router";
import { GateDashboard } from "@/components/gate-dashboard";
import { runIntegrityScan } from "@/lib/integrity/scan";

export const Route = createFileRoute("/")({
  loader: () => runIntegrityScan(),
  component: Home,
  pendingComponent: Pending,
});

function Home() {
  const report = Route.useLoaderData();
  return <GateDashboard initial={report} />;
}

function Pending() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-3 px-6 text-muted">
      <p className="text-sm tracking-wide">저장소를 스캔하는 중</p>
    </main>
  );
}
