import Link from "next/link";

export default function NotFound() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 px-6 text-center">
      <p className="text-sm font-bold uppercase tracking-widest text-sky-600">404</p>
      <h1 className="mt-2 text-3xl font-bold tracking-tight text-[#0B1E3D]">Page not found</h1>
      <p className="mt-2 max-w-md text-sm text-slate-500">
        The page you are looking for does not exist or has been moved.
      </p>
      <Link
        href="/"
        className="mt-6 inline-flex h-10 items-center justify-center rounded-lg bg-[#0B1E3D] px-5 text-sm font-medium text-white hover:bg-[#112A54] transition"
      >
        Return to Dashboard
      </Link>
    </div>
  );
}
