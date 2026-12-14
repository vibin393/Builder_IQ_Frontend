"use client";

import { Button } from "@/components/Button";
import { ContractsNav, StatusPill, usd } from "@/components/contracts/common";
import { AcctSettingsCard, ExportWizard } from "@/components/contracts/ExportWizard";
import { useToast } from "@/components/Toast";
import { Card, DataTable, day, Loading, PageHeader } from "@/components/ui";
import { useAsync } from "@/lib/hooks";
import { contracts } from "@/lib/pkg/pkg_contracts";

/** Accounting export of purchase orders (Buildtopia Linktopia): wizard, export log, settings. */
export default function POAccountingPage() {
  const toast = useToast();
  const log = useAsync(() => contracts.exports(), []);
  return (
    <>
      <PageHeader title="Purchase order export"
        subtitle="Send approved purchase orders to QuickBooks (IIF / CSV), Timberline / Sage 300 CRE (JCE) or a generic CSV, picked by community, lot and trade partner. Each PO goes once; void a batch to release its POs." />
      <ContractsNav active="accounting" />
      <div className="grid gap-5">
        <ExportWizard onExported={log.reload} />
        <Card title="Export log" padded={false}>
          {log.data ? (
            <DataTable columns={[{ key: "n", label: "Batch" }, { key: "d", label: "Date" }, { key: "f", label: "Format" }, { key: "g", label: "Files" },
              { key: "p", label: "Pay date" }, { key: "c", label: "POs", align: "right" }, { key: "t", label: "Total", align: "right" }, { key: "s", label: "Status" }, { key: "a", label: "" }]}
              empty="No exports yet.">
              {log.data.map((x) => (
                <tr key={x.id} data-testid="export-log-row">
                  <td className="font-mono">{x.batch_number}</td><td>{day(x.created_at)}</td><td>{x.format}</td><td>{x.file_grouping}</td><td>{day(x.pay_date)}</td>
                  <td className="num">{x.po_count}</td><td className="num">{usd(x.total, 2)}</td><td><StatusPill status={x.status} /></td>
                  <td className="whitespace-nowrap">
                    <Button size="sm" onClick={() => contracts.downloadExport(x.id)}>Download</Button>
                    {x.status !== "void" && <Button size="sm" variant="danger" onClick={async () => {
                      const reason = prompt("Why void this export? Its POs return to the queue.");
                      if (!reason) return;
                      try { await contracts.voidExport(x.id, reason); log.reload(); } catch (e) { toast.error("Failed", e instanceof Error ? e.message : undefined); }
                    }}>Void</Button>}
                  </td>
                </tr>
              ))}
            </DataTable>
          ) : <Loading />}
        </Card>
        <AcctSettingsCard />
      </div>
    </>
  );
}
