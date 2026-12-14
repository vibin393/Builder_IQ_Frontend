"use client";

/**
 * <PrintButton /> — print / save-as-PDF the current record (GLB-08).
 *
 * Global print CSS (globals.css, `@media print`) hides the app chrome (sidebar, top
 * bar, buttons) so only the record prints. Mark anything else that should not print
 * with className="no-print"; wrap the printable area in className="print-area" to
 * print only that part.
 */

import { Button } from "@/components/Button";

export function PrintButton({ label = "Print", title = "Print or save as PDF" }: { label?: string; title?: string }) {
  return (
    <Button variant="ghost" icon="documents" title={title} className="no-print" onClick={() => window.print()}>
      {label}
    </Button>
  );
}

export default PrintButton;
