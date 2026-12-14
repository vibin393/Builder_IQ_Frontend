"use client";

import { PbNav } from "@/components/planbudget/common";
import { TemplatesView } from "@/components/planbudget/TemplatesView";
import { PageHeader } from "@/components/ui";

export default function TemplateBudgetsPage() {
  return (
    <>
      <PageHeader title="Template budgets"
        subtitle="Company-level proforma templates (UOM / Base / Option). Copy a template into one or many plans, or refresh it from a plan's proforma budget." />
      <PbNav active="templates" />
      <TemplatesView />
    </>
  );
}
