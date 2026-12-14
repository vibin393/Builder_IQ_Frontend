"use client";

import { useParams } from "next/navigation";

import { useUser } from "@/components/AppShell";
import { ChangeOrderRecord } from "@/components/pkg/pkg_changes/ChangeOrderRecord";

export default function ChangeOrderPage() {
  const { id } = useParams<{ id: string }>();
  const user = useUser();
  const canApprove = user?.role === "owner" || user?.role === "admin";
  return <ChangeOrderRecord id={id} canApprove={canApprove} />;
}
