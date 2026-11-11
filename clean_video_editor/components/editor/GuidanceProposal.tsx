"use client";
import { useState } from "react";
import type { Entry } from "./types";

export function GuidanceProposal({ proposal, applied, disabled, stale, onApply }: {
  proposal: NonNullable<Entry["guidanceProposal"]>; applied: boolean; disabled: boolean; stale: boolean; onApply: () => Promise<boolean>;
}) {
  const [saving, setSaving] = useState(false);
  return <div className="editor-guidance-proposal">
    <details open><summary>Proposed {proposal.kind === "brief" ? "brief" : "brand attributes"}</summary>
      <p>{proposal.text}</p>
      {!!proposal.choices.length && <><strong>New protected choices</strong><ul>{proposal.choices.map((choice, index) => <li key={index}>{choice.text}</li>)}</ul></>}
    </details>
    <button type="button" disabled={applied || disabled || stale || saving} onClick={async () => { setSaving(true); try { await onApply(); } finally { setSaving(false); } }}>{applied ? "Applied" : saving ? "Applying…" : `Apply ${proposal.kind}`}</button>
    {!applied && stale && <small>The brief changed. Ask for an updated proposal.</small>}
  </div>;
}
