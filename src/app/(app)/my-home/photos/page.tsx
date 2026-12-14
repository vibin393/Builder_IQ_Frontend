"use client";

/** Homeowner portal → Photos: folders your builder shared with you (POR-01), with upload where allowed. */

import { PortalFiles } from "@/components/pkg/pkg_files/PortalFiles";
import { PageHeader } from "@/components/ui";

export default function MyHomePhotosPage() {
  return (
    <>
      <PageHeader title="Photos" subtitle="Photos your builder has shared about your home. Folders marked “You can upload” accept files from you." />
      <PortalFiles audience="owner" kind="photo" title="All folders" />
    </>
  );
}
