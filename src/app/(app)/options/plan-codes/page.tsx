"use client";

import { OptionsSubnav } from "@/components/optplus/common";
import { PlanOptionCodes } from "@/components/optplus/PlanOptionCodes";
import { PageHeader } from "@/components/ui";

export default function PlanOptionCodesPage() {
  return (
    <>
      <PageHeader title="Plan option codes" subtitle="Options offered on each plan: category, status, requires / excludes relationships and room options. Select many to update their status." />
      <OptionsSubnav />
      <PlanOptionCodes />
    </>
  );
}
