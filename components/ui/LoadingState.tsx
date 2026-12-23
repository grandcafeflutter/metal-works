"use client";

import { LoaderCircle } from "lucide-react";

export function LoadingState({ label = "Loading data", percent, modal = true }: { label?: string; percent?: number; modal?: boolean }) {
  const boundedPercent = percent === undefined ? undefined : Math.min(100, Math.max(0, Math.round(percent)));
  const content = <div className="flex flex-col items-center justify-center gap-3 text-center">
    <LoaderCircle size={30} className="animate-spin text-emerald-300" aria-hidden="true" />
    <div><p className="text-sm font-medium text-slate-300">{label}</p>{boundedPercent !== undefined && <p className="mt-1 text-xs tabular-nums text-slate-500">{boundedPercent}% complete</p>}</div>
    {boundedPercent !== undefined && <div className="h-1.5 w-48 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-emerald-400 transition-[width] duration-300" style={{ width: `${boundedPercent}%` }} /></div>}
  </div>;

  if (!modal) {
    return <div className="py-8" role="status" aria-live="polite">{content}</div>;
  }

  return <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label={label}>
    <div className="w-full max-w-sm rounded-2xl border border-white/10 bg-[#0b1913] p-6 shadow-2xl">
      <div role="status" aria-live="polite">{content}</div>
    </div>
  </div>;
}
