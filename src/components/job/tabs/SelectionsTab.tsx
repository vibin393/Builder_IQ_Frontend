"use client";

import { useState } from "react";

import { RoomOptionPicker } from "@/components/optplus/RoomOptionPicker";
import { SelectionsBoard } from "@/components/pkg/pkg_changes/SelectionsBoard";

import type { JobTabProps } from "./types";

/**
 * The job's selections: Card View / List / Hierarchy / Allowances, ad-hoc
 * selections with choices, installers and subs/vendors, release to the client,
 * import and print — plus catalog options. Confirming still runs the contract →
 * budget → schedule cascade.
 *
 * Above the board (pkg_optplus): catalog options grouped by room, with option
 * requires / excludes rules checked before saving and an audited override.
 */
export default function SelectionsTab({ job, reload }: JobTabProps) {
  const [nonce, setNonce] = useState(0);
  return (
    <>
      <RoomOptionPicker jobId={job.id} onChange={() => { setNonce((n) => n + 1); reload(); }} />
      <SelectionsBoard key={nonce} jobId={job.id} planId={job.plan_id} onChange={reload} />
    </>
  );
}
