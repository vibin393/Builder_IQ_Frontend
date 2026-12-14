"use client";

/** Homeowner portal → Videos: folders your builder shared with you (POR-01), with upload where allowed. */

import { PortalFiles } from "@/components/pkg/pkg_files/PortalFiles";
import { PageHeader } from "@/components/ui";

export default function MyHomeVideosPage() {
  return (
    <>
      <PageHeader title="Videos" subtitle="Videos your builder has shared about your home. Folders marked “You can upload” accept files from you." />
      <PortalFiles audience="owner" kind="video" title="All folders" />
    </>
  );
}
