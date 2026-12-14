"use client";

import { useEffect, useState } from "react";

import { useToast } from "@/components/Toast";
import { salesdesk } from "@/lib/pkg/pkg_salesdesk";
import type { MortgageCompany, ProspectType, SalesInfo } from "@/types/pkg/pkg_salesdesk";

import { errMsg } from "./common";

/**
 * Prospect type code + lender pick for one lead. Self-contained so the lead detail page can
 * drop it in: <LeadSalesInfo leadId={lead.id} />. Saves on every change.
 */
export function LeadSalesInfo({ leadId, compact = false, types: typesIn, companies: companiesIn, onSaved }: {
  leadId: string; compact?: boolean; types?: ProspectType[]; companies?: MortgageCompany[]; onSaved?: (s: SalesInfo) => void;
}) {
  const toast = useToast();
  const [info, setInfo] = useState<SalesInfo | null>(null);
  const [types, setTypes] = useState<ProspectType[]>(typesIn ?? []);
  const [cos, setCos] = useState<MortgageCompany[]>(companiesIn ?? []);
  useEffect(() => {
    salesdesk.salesInfo(leadId).then(setInfo).catch(() => undefined);
    if (!typesIn) salesdesk.types().then(setTypes).catch(() => undefined);
    if (!companiesIn) salesdesk.companies().then(setCos).catch(() => undefined);
  }, [leadId, typesIn, companiesIn]);
  async function save(patch: Partial<SalesInfo>) {
    try { const s = await salesdesk.putSalesInfo(leadId, patch); setInfo(s); onSaved?.(s); toast.success("Saved"); }
    catch (e) { toast.error("Could not save", errMsg(e)); }
  }
  if (!info) return null;
  const co = cos.find((c) => c.id === info.mortgage_company_id);
  const cls = compact ? "input text-xs" : "input";
  return (
    <div className={compact ? "flex flex-wrap gap-1" : "grid grid-cols-2 gap-2"} data-testid={`lsi-${leadId}`}>
      <select className={cls} value={info.prospect_type_id ?? ""} aria-label="Prospect type" data-testid="lsi-type"
        onChange={(e) => save({ prospect_type_id: e.target.value || null })}>
        <option value="">Type —</option>
        {types.filter((t) => t.is_active || t.id === info.prospect_type_id).map((t) => <option key={t.id} value={t.id}>{t.code} {t.label}</option>)}
      </select>
      <select className={cls} value={info.mortgage_company_id ?? ""} aria-label="Mortgage company" data-testid="lsi-company"
        onChange={(e) => save({ mortgage_company_id: e.target.value || null, loan_officer_id: null, loan_program_id: null })}>
        <option value="">Lender —</option>
        {cos.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
      </select>
      {co && (
        <>
          <select className={cls} value={info.loan_officer_id ?? ""} aria-label="Loan officer" data-testid="lsi-officer"
            onChange={(e) => save({ loan_officer_id: e.target.value || null })}>
            <option value="">Loan officer —</option>
            {co.officers.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
          </select>
          <select className={cls} value={info.loan_program_id ?? ""} aria-label="Loan program"
            onChange={(e) => save({ loan_program_id: e.target.value || null })}>
            <option value="">Program —</option>
            {co.programs.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </>
      )}
    </div>
  );
}
