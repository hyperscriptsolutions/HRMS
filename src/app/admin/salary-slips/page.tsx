"use client";

import React, { useEffect, useState, useCallback } from "react";
import { Download, Eye, EyeOff, ReceiptText } from "lucide-react";
import { toast } from "sonner";
import { PageHeader, LoadingState, EmptyState, ErrorBanner } from "@/components/ui/feedback";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, Label } from "@/components/ui/form-controls";
import { apiFetch } from "@/lib/api-client";
import { formatCurrency, formatDisplayDate, formatMonthLabel } from "@/lib/format";

interface SlipRow {
  _id: string;
  month: string;
  slipNumber: string;
  employee: { _id: string; fullName: string; employeeCode: string; department: string };
  snapshot: { netSalary: number; paymentStatus: string };
  generatedAt: string;
  generatedByName: string;
  isVisibleToEmployee: boolean;
}

export default function AdminSalarySlipsPage() {
  const [slips, setSlips] = useState<SlipRow[]>([]);
  const [month, setMonth] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const qs = month ? `?month=${month}` : "?month=all";
      const res = await apiFetch<SlipRow[]>(`/api/salary-slips${qs}`);
      setSlips(res.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load salary slips.");
    } finally {
      setLoading(false);
    }
  }, [month]);

  useEffect(() => {
    load();
  }, [load]);

  const toggleVisibility = async (slip: SlipRow) => {
    try {
      await apiFetch(`/api/salary-slips/${slip._id}`, {
        method: "PATCH",
        body: JSON.stringify({ isVisibleToEmployee: !slip.isVisibleToEmployee }),
      });
      toast.success(
        !slip.isVisibleToEmployee ? "Published to employee portal" : "Hidden from employee portal"
      );
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Update failed.");
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Salary Slips"
        description="Immutable finalized monthly salary slips with branded PDF generation."
        actions={
          <div className="flex items-center gap-2">
            <Label htmlFor="slip-month">Filter Month</Label>
            <Input
              id="slip-month"
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="h-9 w-44"
            />
            {month ? (
              <Button variant="ghost" size="sm" onClick={() => setMonth("")}>
                All
              </Button>
            ) : null}
          </div>
        }
      />

      {loading ? (
        <LoadingState />
      ) : error ? (
        <ErrorBanner message={error} onRetry={load} />
      ) : slips.length === 0 ? (
        <EmptyState
          icon={<ReceiptText className="h-6 w-6" />}
          title="No salary slips generated yet"
          description="Finalize a monthly payroll record to lock its snapshot and generate a PDF salary slip."
        />
      ) : (
        <Card className="overflow-hidden">
          <div tabIndex={0} role="region" aria-label="Salary slips" className="hs-table-wrapper">
            <table className="min-w-[820px] text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-600">
                <tr>
                  <th className="border-b px-4 py-3">Slip Number</th>
                  <th className="border-b px-4 py-3">Employee</th>
                  <th className="border-b px-4 py-3">Salary Month</th>
                  <th className="border-b px-4 py-3 text-right">Net Payable</th>
                  <th className="border-b px-4 py-3">Status</th>
                  <th className="border-b px-4 py-3">Employee Visibility</th>
                  <th className="border-b px-4 py-3 text-right">PDF</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {slips.map((s) => (
                  <tr key={s._id} className="hover:bg-slate-50/70">
                    <th scope="row" className="px-4 py-3 font-mono text-xs font-semibold text-sky-700 bg-white">
                      {s.slipNumber}
                    </th>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{s.employee?.fullName}</p>
                      <p className="text-xs text-slate-500">
                        {s.employee?.employeeCode} • {s.employee?.department}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <p className="font-medium text-slate-800">{formatMonthLabel(s.month)}</p>
                      <p className="text-slate-400">Issued {formatDisplayDate(s.generatedAt)}</p>
                    </td>
                    <td className="px-4 py-3 text-right font-bold tabular-nums text-[#0B1E3D]">
                      {formatCurrency(s.snapshot?.netSalary ?? 0)}
                    </td>
                    <td className="px-4 py-3">
                      <Badge
                        variant={
                          s.snapshot?.paymentStatus === "paid"
                            ? "success"
                            : s.snapshot?.paymentStatus === "processed"
                              ? "cyan"
                              : "default"
                        }
                      >
                        {s.snapshot?.paymentStatus || "pending"}
                      </Badge>
                    </td>
                    <td className="px-4 py-3">
                      <Button variant="outline" size="sm" onClick={() => toggleVisibility(s)}>
                        {s.isVisibleToEmployee ? (
                          <>
                            <Eye className="h-3.5 w-3.5 text-emerald-600" /> Visible
                          </>
                        ) : (
                          <>
                            <EyeOff className="h-3.5 w-3.5 text-slate-400" /> Hidden
                          </>
                        )}
                      </Button>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <a
                        href={`/api/salary-slips/${s._id}/pdf`}
                        className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[#0B1E3D] px-3 text-xs font-medium text-white hover:bg-[#112A54]"
                      >
                        <Download className="h-3.5 w-3.5" /> Download PDF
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
