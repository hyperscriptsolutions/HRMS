import React from "react";

export function BrandLogo({ dark = false }: { dark?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-sky-400 to-sky-600 shadow-sm shadow-sky-500/25">
        <svg viewBox="0 0 24 24" className="h-5 w-5 text-white" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 5v14M13 5v14M5 12h8" />
          <path d="M19 8.5c-.8-1-2-1.5-3.2-1.5-1.6 0-2.8.8-2.8 2s1.2 1.8 2.8 2.2c1.8.4 3.2 1.1 3.2 2.8s-1.4 2.5-3.3 2.5c-1.4 0-2.7-.5-3.5-1.6" />
        </svg>
      </div>
      <div className="leading-tight">
        <p className={dark ? "text-sm font-bold tracking-tight text-white" : "text-sm font-bold tracking-tight text-[#0B1E3D]"}>
          Hyperscript
        </p>
        <p className={dark ? "text-[10px] font-medium uppercase tracking-widest text-sky-300" : "text-[10px] font-medium uppercase tracking-widest text-sky-600"}>
          Solutions HRMS
        </p>
      </div>
    </div>
  );
}
