"use client";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen flex flex-col items-center justify-center bg-slate-50 px-6 text-center font-sans text-slate-900">
        <h1 className="text-2xl font-bold text-[#0B1E3D]">Application Error</h1>
        <p className="mt-2 text-sm text-slate-500">
          Please refresh the page or try again.
        </p>
        <button
          type="button"
          onClick={reset}
          className="mt-6 inline-flex h-10 items-center justify-center rounded-lg bg-sky-600 px-5 text-sm font-medium text-white hover:bg-sky-700 cursor-pointer"
        >
          Reload
        </button>
      </body>
    </html>
  );
}
