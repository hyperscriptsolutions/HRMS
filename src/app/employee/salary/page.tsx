"use client";

import React, { useEffect, useState } from "react";
import { Download, ReceiptText } from "lucide-react";
import { PageHeader, LoadingState, EmptyState, ErrorBanner } from "@/components/ui/feedback";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { apiFetch } from "@/lib/api-client";
import { formatCurrency, formatDisplayDate, formatMonthLabel } from "@/lib/format";

interface SlipRow {
  _id: string;
  month: string;
  slipNumber: string;
  generatedAt: string;
  snapshot: {
    earnings: { grossSalary: number; basicSalary: number; hra: number; otherAllowances: number };
    deductions: { totalDeductions: number; shortLeaveDeduction: number; unpaidLeaveDeduction: number; absentDeduction: number };
    netSalary: number;
    paymentStatus: string;
  };
}

interface EmpSalarySummary {
  monthlyFixedSalary: number;
  basicSalary: number;
  hra: number;
  otherAllowances: number;
}

export default function EmployeeSalaryPage() {
  const [slips, setSlips] = useState<SlipRow[]>([]);
  const [emp, setEmp] = useState<EmpSalarySummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      try {
        const [slipRes, dashRes] = await Promise.all([
          apiFetch<SlipRow[]>("/api/salary-slips"),
          apiFetch<{ employee: EmpSalarySummary }>("/api/dashboard/employee"),
        ]);
        setSlips(slipRes.data);
        setEmp(dashRes.data.employee);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load salary info.");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  if (loading) return <LoadingState />;
  if (error) return <ErrorBanner message={error} />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Salary & Slips"
        description="View your fixed salary structure and download finalized monthly PDF salary slips."
      />

      {emp ? (
        <Card className="border-t-4 border-t-[#0B1E3D]">
          <CardHeader>
            <CardTitle>Monthly Fixed Compensation</CardTitle>
            <CardDescription>Salary components are configured by Hyperscript Solutions HR.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-lg bg-slate-50 p-3">
              <p className="text-xs text-slate-500">Total Fixed</p>
              <p className="mt-1 text-lg font-bold text-[#0B1E3D]">
                {formatCurrency(emp.monthlyFixedSalary)}
              </p>
            </div>
            {emp.basicSalary > 0 ? (
              <div className="rounded-lg bg-slate-50 p-3">
                <p className="text-xs text-slate-500">Basic</p>
                <p className="mt-1 text-lg font-semibold text-slate-800">{formatCurrency(emp.basicSalary)}</p>
              </div>
            ) : null}
            {emp.hra > 0 ? (
              <div className="rounded-lg bg-slate-50 p-3">
                <p className="text-xs text-slate-500">HRA</p>
                <p className="mt-1 text-lg font-semibold text-slate-800">{formatCurrency(emp.hra)}</p>
              </div>
            ) : null}
            {emp.otherAllowances > 0 ? (
              <div className="rounded-lg bg-slate-50 p-3">
                <p className="text-xs text-slate-500">Other Allowances</p>
                <p className="mt-1 text-lg font-semibold text-slate-800">
                  {formatCurrency(emp.otherAllowances)}
                </p>
              </div>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      {slips.length === 0 ? (
        <EmptyState
          icon={<ReceiptText className="h-6 w-6" />}
          title="No finalized salary slips yet"
          description="Once HR finalizes monthly payroll, your downloadable salary slips will appear here."
        />
      ) : (
        <Card className="overflow-hidden">
          <div tabIndex={0} role="region" aria-label="My salary slips" className="hs-table-wrapper">
            <table className="min-w-[740px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-600">
                <tr>
                  <th className="border-b px-4 py-3">Month</th>
                  <th className="border-b px-4 py-3">Slip Number</th>
                  <th className="border-b px-4 py-3 text-right">Gross</th>
                  <th className="border-b px-4 py-3 text-right">Deductions</th>
                  <th className="border-b px-4 py-3 text-right">Net Payable</th>
                  <th className="border-b px-4 py-3">Status</th>
                  <th className="border-b px-4 py-3 text-right">PDF</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {slips.map((s) => (
                  <tr key={s._id}>
                    <td className="px-4 py-3 font-medium">
                      {formatMonthLabel(s.month)}
                      <p className="text-[11px] text-slate-400">Issued {formatDisplayDate(s.generatedAt)}</p>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-sky-700">{s.slipNumber}</td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {formatCurrency(s.snapshot.earnings.grossSalary)}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-rose-700">
                      {formatCurrency(s.snapshot.deductions.totalDeductions)}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums font-bold text-[#0B1E3D]">
                      {formatCurrency(s.snapshot.netSalary)}
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={s.snapshot.paymentStatus === "paid" ? "success" : "cyan"}>
                        {s.snapshot.paymentStatus}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <a
                        href={`/api/salary-slips/${s._id}/pdf`}
                        className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[#0B1E3D] px-3 text-xs font-medium text-white hover:bg-[#112A54]"
                      >
                        <Download className="h-3.5 w-3.5" /> PDF
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
