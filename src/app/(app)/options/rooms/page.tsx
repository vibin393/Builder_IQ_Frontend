"use client";

import { OptionsSubnav } from "@/components/optplus/common";
import { RoomsManager } from "@/components/optplus/RoomsManager";
import { PageHeader } from "@/components/ui";

export default function RoomsPage() {
  return (
    <>
      <PageHeader title="Rooms" subtitle="The company room list used by options, plans and job selections." />
      <OptionsSubnav />
      <RoomsManager />
    </>
  );
}
