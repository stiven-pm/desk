"use client";

import { DeskInboxPanel } from "@/components/inbox-panel";
import { DashboardPageHeader } from "@/components/dashboard-page-header";
import { DashboardShell } from "@/components/shell";

export default function PanelPage() {
  return (
    <DashboardShell workspace>
      <DashboardPageHeader title="Bandeja" />
      <div className="flex min-h-0 flex-1 flex-col">
        <DeskInboxPanel />
      </div>
    </DashboardShell>
  );
}
