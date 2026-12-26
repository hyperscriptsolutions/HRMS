"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Lock, ShieldCheck, Loader2, ArrowRight } from "lucide-react";
import { toast } from "sonner";
import { BrandLogo } from "@/components/layout/BrandLogo";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/form-controls";
import { apiFetch } from "@/lib/api-client";

export default function LoginPage() {
  const router = useRouter();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const res = await apiFetch<{ user: { role: string; fullName: string } }>("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({
          identifier: identifier.trim(),
          password,
          rememberMe,
        }),
      });
      toast.success(`Welcome back, ${res.data.user.fullName}`);
      if (res.data.user.role === "super_admin") {
        router.push("/admin");
      } else {
        router.push("/employee");
      }
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to sign in.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-2 bg-slate-50">
      {/* Left Brand Panel */}
      <div className="relative hidden lg:flex flex-col justify-between bg-[#0B1E3D] p-12 text-white overflow-hidden">
        <div className="absolute -right-24 -top-24 h-96 w-96 rounded-full bg-sky-500/15 blur-3xl" />
        <div className="absolute -left-24 bottom-0 h-80 w-80 rounded-full bg-cyan-400/10 blur-3xl" />

        <div className="relative z-10">
          <BrandLogo dark />
        </div>

        <div className="relative z-10 max-w-md space-y-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-sky-400/30 bg-sky-500/10 px-3 py-1 text-xs font-medium text-sky-300">
            <ShieldCheck className="h-3.5 w-3.5" />
            Role-Based Internal Workforce Platform
          </div>
          <h1 className="text-4xl font-bold leading-tight tracking-tight">
            People, Attendance & Payroll — engineered for precision.
          </h1>
          <p className="text-slate-300 text-sm leading-relaxed">
            Centralized HR operations for Hyperscript Solutions Pvt. Ltd. featuring automated
            monthly payroll snapshots, short-leave allowance tracking, private document vaults,
            and instant PDF salary slips.
          </p>

          <div className="grid grid-cols-3 gap-4 pt-4 border-t border-white/10">
            <div>
              <p className="text-2xl font-bold text-sky-400">13+</p>
              <p className="text-xs text-slate-400">Indexed Collections</p>
            </div>
            <div>
              <p className="text-2xl font-bold text-sky-400">RBAC</p>
              <p className="text-xs text-slate-400">Server-Enforced</p>
            </div>
            <div>
              <p className="text-2xl font-bold text-sky-400">PDF</p>
              <p className="text-xs text-slate-400">Locked Salary Slips</p>
            </div>
          </div>
        </div>

        <div className="relative z-10 text-xs text-slate-400">
          © {new Date().getFullYear()} Hyperscript Solutions Pvt. Ltd. Internal Authorized Access Only.
        </div>
      </div>

      {/* Right Sign-In Form */}
      <div className="flex flex-col items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-md space-y-8">
          <div className="lg:hidden flex justify-center">
            <BrandLogo />
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
            <div className="mb-6 space-y-1.5">
              <h2 className="text-2xl font-bold tracking-tight text-[#0B1E3D]">Sign in to HRMS</h2>
              <p className="text-sm text-slate-500">
                Enter your Admin ID, Employee ID, or company email to access your dashboard.
              </p>
            </div>

            {error ? (
              <div
                role="alert"
                className="mb-5 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
              >
                {error}
              </div>
            ) : null}

            <form method="post" onSubmit={handleSubmit} className="space-y-5">
              <div className="space-y-2">
                <Label htmlFor="login-identifier">
                  Admin ID, Employee ID, or Email <span className="text-rose-500" aria-hidden="true">*</span>
                </Label>
                <Input
                  id="login-identifier"
                  name="identifier"
                  type="text"
                  autoComplete="username"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  enterKeyHint="next"
                  required
                  placeholder="admin, HS-0001, or name@hyperscriptsolutions.com"
                  value={identifier}
                  onChange={(e) => {
                    setIdentifier(e.target.value);
                    if (error) setError("");
                  }}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="login-password">
                  Password <span className="text-rose-500" aria-hidden="true">*</span>
                </Label>
                <div className="relative">
                  <Input
                    id="login-password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    enterKeyHint="done"
                    required
                    minLength={6}
                    placeholder="Enter your password"
                    className="pr-10"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (error) setError("");
                    }}
                  />
                  <button
                    type="button"
                    aria-pressed={showPassword}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-2.5">
                <input
                  id="remember-me"
                  name="rememberMe"
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-sky-600 accent-sky-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2 cursor-pointer"
                />
                <Label htmlFor="remember-me" className="text-sm font-medium text-slate-700 cursor-pointer select-none">
                  Remember me for 7 days
                </Label>
              </div>

              <Button type="submit" variant="primary" size="lg" className="w-full" disabled={submitting}>
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" /> Signing in...
                  </>
                ) : (
                  <>
                    <Lock className="h-4 w-4" /> Sign In <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </Button>
            </form>

            {process.env.NODE_ENV !== "production" ? (
              <div className="mt-6 rounded-xl border border-sky-200 bg-sky-50/70 p-3.5 text-xs text-slate-700">
                <p className="font-semibold text-[#0B1E3D] mb-2">Development Quick Fill</p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIdentifier("admin");
                      setPassword("Admin@12345");
                    }}
                    className="rounded-md bg-white border border-sky-200 px-2.5 py-1 text-xs font-medium text-sky-700 hover:bg-sky-100 cursor-pointer"
                  >
                    Super Admin (admin)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIdentifier("HS-0001");
                      setPassword("Employee@123");
                    }}
                    className="rounded-md bg-white border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    Employee (HS-0001)
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
