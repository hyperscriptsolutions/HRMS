"use client";

import { useEffect } from "react";

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[HRMS Error Boundary]", error);
  }, [error]);

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 px-6 text-center">
      <p className="text-sm font-bold uppercase tracking-widest text-rose-600">Error</p>
      <h1 className="mt-2 text-2xl font-bold tracking-tight text-[#0B1E3D]">
        Something went wrong
      </h1>
      <p className="mt-2 max-w-md text-sm text-slate-500">
        An unexpected error occurred while loading this page. Please try again.
      </p>
      <button
        type="button"
        onClick={reset}
        className="mt-6 inline-flex h-10 items-center justify-center rounded-lg bg-sky-600 px-5 text-sm font-medium text-white hover:bg-sky-700 transition cursor-pointer"
      >
        Try Again
      </button>
    </div>
  );
}
