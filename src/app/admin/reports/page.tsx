"use client";

import React, { useEffect, useState, useCallback } from "react";
import { FileSpreadsheet, FileDown, BarChart3 } from "lucide-react";
import { PageHeader, LoadingState, ErrorBanner } from "@/components/ui/feedback";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/form-controls";
import { apiFetch } from "@/lib/api-client";
import { currentMonthISO } from "@/lib/format";

const REPORT_TYPES = [
  { id: "employees", label: "Employee Directory", desc: "All employees, designations, contacts, and base salaries" },
  { id: "attendance", label: "Monthly Attendance", desc: "Employee-wise present, half-day, absent, late, and hours" },
  { id: "late-arrivals", label: "Late Arrival Report", desc: "Detailed log of late check-ins and duration" },
  { id: "leaves", label: "Full-Day Leave Report", desc: "Paid and unpaid leave applications and approval status" },
  { id: "short-leaves", label: "Short Leave Report", desc: "Short-leave windows, durations, and allowance categories" },
  { id: "payroll", label: "Payroll Report", desc: "Gross, deductions, short-leave deductions, and net salary" },
  { id: "salary-expense", label: "Salary Expense Report", desc: "Department-wise monthly salary cost summary" },
  { id: "salary-history", label: "Employee Salary History", desc: "Multi-month payroll payouts per employee" },
] as const;

interface ReportData {
  title: string;
  month: string;
  columns: Array<{ header: string; key: string }>;
  rows: Array<Record<string, unknown>>;
}

export default function AdminReportsPage() {
  const [selected, setSelected] = useState<string>("attendance");
  const [month, setMonth] = useState(currentMonthISO());
  const [report, setReport] = useState<ReportData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await apiFetch<ReportData>(`/api/reports/${selected}?month=${month}&format=json`);
      setReport(res.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load report.");
    } finally {
      setLoading(false);
    }
  }, [selected, month]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports & Analytics"
        description="Preview company-wide HR and payroll reports and export formatted Excel (.xlsx) or PDF files."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Label htmlFor="rep-month" className="whitespace-nowrap">Month</Label>
            <Input
              id="rep-month"
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="h-9 w-44"
            />
            <a
              href={`/api/reports/${selected}?month=${month}&format=xlsx`}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 text-xs font-medium text-white hover:bg-emerald-700"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" /> Export Excel
            </a>
            <a
              href={`/api/reports/${selected}?month=${month}&format=pdf`}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#0B1E3D] px-3.5 text-xs font-medium text-white hover:bg-[#112A54]"
            >
              <FileDown className="h-3.5 w-3.5" /> Export PDF
            </a>
          </div>
        }
      />

      {/* Report selector cards */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {REPORT_TYPES.map((r) => {
          const active = selected === r.id;
          return (
            <button
              key={r.id}
              type="button"
              onClick={() => setSelected(r.id)}
              className={`text-left rounded-xl border p-4 transition cursor-pointer ${
                active
                  ? "border-sky-500 bg-sky-50/70 shadow-sm ring-1 ring-sky-500/30"
                  : "border-slate-200 bg-white hover:border-slate-300"
              }`}
            >
              <div className="flex items-center gap-2">
                <BarChart3 className={`h-4 w-4 ${active ? "text-sky-600" : "text-slate-400"}`} />
                <p className="text-sm font-semibold text-slate-900">{r.label}</p>
              </div>
              <p className="mt-1 text-xs text-slate-500 line-clamp-2">{r.desc}</p>
            </button>
          );
        })}
      </div>

      {/* Preview Table */}
      <Card>
        <CardHeader>
          <CardTitle>{report?.title || "Report Preview"}</CardTitle>
          <CardDescription>{report ? `${report.rows.length} record(s) found` : ""}</CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <LoadingState label="Generating report preview..." />
          ) : error ? (
            <ErrorBanner message={error} onRetry={load} />
          ) : !report || report.rows.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-500">
              No records available for the selected report and month.
            </p>
          ) : (
            <div tabIndex={0} role="region" aria-label={report.title} className="hs-table-wrapper">
              <table className="min-w-[780px] text-left text-xs">
                <thead className="bg-slate-50 uppercase text-slate-600">
                  <tr>
                    {report.columns.map((c) => (
                      <th key={c.key} className="border-b px-3 py-2.5 font-semibold whitespace-nowrap">
                        {c.header}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {report.rows.map((row, idx) => (
                    <tr key={idx} className="hover:bg-slate-50/70">
                      {report.columns.map((c) => (
                        <td key={c.key} className="px-3 py-2.5 text-slate-700 whitespace-nowrap">
                          {String(row[c.key] ?? "—")}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
