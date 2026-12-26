"use client";

import React, { useEffect, useState, useCallback } from "react";
import {
  Calculator,
  Lock,
  PlusCircle,
  Edit3,
  Download,
  Wallet,
  CheckCircle2,
  Loader2,
} from "lucide-react";
import { toast } from "sonner";
import { PageHeader, LoadingState, EmptyState, ErrorBanner, StatCard } from "@/components/ui/feedback";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, Label, SelectNative } from "@/components/ui/form-controls";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { apiFetch } from "@/lib/api-client";
import { currentMonthISO, formatCurrency, formatCurrencyCompact, formatMonthLabel } from "@/lib/format";

interface PayrollRow {
  _id: string;
  month: string;
  employee: {
    _id: string;
    fullName: string;
    employeeCode: string;
    department: string;
    designation: string;
  };
  status: "draft" | "reviewed" | "finalized";
  paymentStatus: "pending" | "processed" | "paid";
  metrics: {
    scheduledWorkingDays: number;
    salaryDivisor: number;
    dailySalary: number;
    presentDays: number;
    halfDays: number;
    paidLeaveDays: number;
    unpaidLeaveDays: number;
    absentDays: number;
    payableDays: number;
    shortLeaveExceedingAllowance: number;
    excessShortLeaveMinutes: number;
    overtimeHours: number;
  };
  earnings: {
    basicSalary: number;
    hra: number;
    otherAllowances: number;
    incentives: number;
    overtime: number;
    bonus: number;
    adjustmentAdditions: number;
    grossSalary: number;
  };
  deductions: {
    unpaidLeaveDeduction: number;
    absentDeduction: number;
    halfDayDeduction: number;
    shortLeaveDeduction: number;
    pfDeduction: number;
    esiDeduction: number;
    otherDeductions: number;
    adjustmentDeductions: number;
    totalDeductions: number;
  };
  netSalary: number;
  adjustments: Array<{
    type: string;
    label: string;
    amount: number;
    reason: string;
  }>;
}

export default function AdminPayrollPage() {
  const [month, setMonth] = useState(currentMonthISO());
  const [rows, setRows] = useState<PayrollRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState("");

  // Edit draft modal
  const [editRow, setEditRow] = useState<PayrollRow | null>(null);
  const [draftForm, setDraftForm] = useState({
    incentives: "0",
    bonus: "0",
    overtimeHours: "0",
    otherDeductions: "0",
    remarks: "",
  });

  // Authorized adjustment modal (post-finalization)
  const [adjustRow, setAdjustRow] = useState<PayrollRow | null>(null);
  const [adjustForm, setAdjustForm] = useState({
    type: "earning" as "earning" | "deduction",
    label: "",
    amount: "",
    reason: "",
  });
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await apiFetch<PayrollRow[]>(`/api/payroll?month=${month}`);
      setRows(res.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load payroll.");
    } finally {
      setLoading(false);
    }
  }, [month]);

  useEffect(() => {
    load();
  }, [load]);

  const handleGenerate = async () => {
    setGenerating(true);
    try {
      const res = await apiFetch<{ count: number; skippedFinalized: number }>(
        "/api/payroll/generate",
        { method: "POST", body: JSON.stringify({ month }) }
      );
      toast.success(
        `Calculated payroll for ${res.data.count} employee(s). (${res.data.skippedFinalized} locked skipped)`
      );
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Generation failed.");
    } finally {
      setGenerating(false);
    }
  };

  const handleFinalize = async (row: PayrollRow) => {
    if (
      !confirm(
        `Finalize and LOCK payroll for ${row.employee.fullName} (${formatCurrency(row.netSalary)})? This generates the employee salary slip snapshot.`
      )
    ) {
      return;
    }
    try {
      await apiFetch(`/api/payroll/${row._id}/finalize`, { method: "POST" });
      toast.success(`Locked payroll & generated salary slip for ${row.employee.fullName}`);
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Finalization failed.");
    }
  };

  const handleMarkPaid = async (row: PayrollRow) => {
    try {
      await apiFetch(`/api/payroll/${row._id}`, {
        method: "PATCH",
        body: JSON.stringify({ paymentStatus: "paid" }),
      });
      toast.success(`Marked ${row.employee.fullName} as Paid.`);
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not update payment status.");
    }
  };

  const handleSaveDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editRow) return;
    setSaving(true);
    try {
      await apiFetch(`/api/payroll/${editRow._id}`, {
        method: "PATCH",
        body: JSON.stringify({
          incentives: Number(draftForm.incentives) || 0,
          bonus: Number(draftForm.bonus) || 0,
          overtimeHours: Number(draftForm.overtimeHours) || 0,
          otherDeductions: Number(draftForm.otherDeductions) || 0,
          remarks: draftForm.remarks,
          status: "reviewed",
        }),
      });
      toast.success("Payroll draft updated.");
      setEditRow(null);
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update draft.");
    } finally {
      setSaving(false);
    }
  };

  const handleApplyAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustRow) return;
    setSaving(true);
    try {
      await apiFetch(`/api/payroll/${adjustRow._id}/adjust`, {
        method: "POST",
        body: JSON.stringify({
          type: adjustForm.type,
          label: adjustForm.label,
          amount: Number(adjustForm.amount),
          reason: adjustForm.reason,
        }),
      });
      toast.success("Authorized adjustment applied with audit trail.");
      setAdjustRow(null);
      setAdjustForm({ type: "earning", label: "", amount: "", reason: "" });
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Adjustment failed.");
    } finally {
      setSaving(false);
    }
  };

  const totalGross = rows.reduce((s, r) => s + r.earnings.grossSalary, 0);
  const totalDed = rows.reduce((s, r) => s + r.deductions.totalDeductions, 0);
  const totalNet = rows.reduce((s, r) => s + r.netSalary, 0);
  const lockedCount = rows.filter((r) => r.status === "finalized").length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Salary & Payroll Engine"
        description={`Calculate, review, adjust, and lock monthly payroll for ${formatMonthLabel(month)}.`}
        actions={
          <>
            <Input
              type="month"
              aria-label="Payroll month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="h-9 w-44"
            />
            <Button variant="primary" size="sm" onClick={handleGenerate} disabled={generating}>
              {generating ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Calculator className="h-4 w-4" />
              )}
              {rows.length > 0 ? "Recalculate Drafts" : "Generate Payroll"}
            </Button>
            <a
              href={`/api/reports/payroll?month=${month}&format=xlsx`}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5" /> Excel
            </a>
          </>
        }
      />

      {rows.length > 0 ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            label="Gross Payroll"
            value={formatCurrencyCompact(totalGross)}
            sublabel={`${rows.length} employees`}
            icon={<Wallet className="h-5 w-5" />}
            accent="navy"
          />
          <StatCard
            label="Total Deductions"
            value={formatCurrencyCompact(totalDed)}
            sublabel="Leaves, absents, short leave, PF/ESI"
            icon={<Calculator className="h-5 w-5" />}
            accent="rose"
          />
          <StatCard
            label="Net Payable"
            value={formatCurrencyCompact(totalNet)}
            sublabel={formatMonthLabel(month)}
            icon={<CheckCircle2 className="h-5 w-5" />}
            accent="emerald"
          />
          <StatCard
            label="Locked Snapshots"
            value={`${lockedCount} / ${rows.length}`}
            sublabel="Finalized & slip generated"
            icon={<Lock className="h-5 w-5" />}
            accent="cyan"
          />
        </div>
      ) : null}

      {loading ? (
        <LoadingState label="Loading payroll..." />
      ) : error ? (
        <ErrorBanner message={error} onRetry={load} />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={<Calculator className="h-6 w-6" />}
          title={`No payroll generated for ${formatMonthLabel(month)}`}
          description="Click Generate Payroll to calculate payable days, unpaid leave deductions, short-leave deductions, overtime, and net salary."
          action={
            <Button variant="primary" onClick={handleGenerate} disabled={generating}>
              <Calculator className="h-4 w-4" /> Generate Payroll Now
            </Button>
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <div tabIndex={0} role="region" aria-label="Monthly payroll sheet" className="hs-table-wrapper">
            <table className="min-w-[1060px] text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-600">
                <tr>
                  <th className="border-b px-4 py-3">Employee</th>
                  <th className="border-b px-3 py-3 text-center">Days (P / PL / UL / A)</th>
                  <th className="border-b px-3 py-3 text-right">Daily Rate</th>
                  <th className="border-b px-3 py-3 text-right">Gross</th>
                  <th className="border-b px-3 py-3 text-right">SL Ded.</th>
                  <th className="border-b px-3 py-3 text-right">Total Ded.</th>
                  <th className="border-b px-3 py-3 text-right">Net Salary</th>
                  <th className="border-b px-3 py-3">Status</th>
                  <th className="border-b px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((r) => (
                  <tr key={r._id} className="hover:bg-slate-50/70">
                    <th scope="row" className="px-4 py-3 font-normal bg-white">
                      <p className="font-semibold text-slate-900">{r.employee?.fullName}</p>
                      <p className="text-xs text-slate-500">
                        {r.employee?.employeeCode} • {r.employee?.department}
                      </p>
                    </th>
                    <td className="px-3 py-3 text-center text-xs tabular-nums whitespace-nowrap">
                      <span className="font-semibold text-emerald-700">{r.metrics.presentDays}</span> /{" "}
                      <span className="text-indigo-700">{r.metrics.paidLeaveDays}</span> /{" "}
                      <span className="text-amber-700">{r.metrics.unpaidLeaveDays}</span> /{" "}
                      <span className="font-semibold text-rose-700">{r.metrics.absentDays}</span>
                      {r.metrics.halfDays > 0 ? (
                        <p className="text-[10px] text-slate-500">{r.metrics.halfDays} half day(s)</p>
                      ) : null}
                    </td>
                    <td className="px-3 py-3 text-right text-xs tabular-nums text-slate-600">
                      {formatCurrency(r.metrics.dailySalary)}
                      <p className="text-[10px] text-slate-400">÷{r.metrics.salaryDivisor}</p>
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums text-slate-800">
                      {formatCurrency(r.earnings.grossSalary)}
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums text-xs text-rose-600">
                      {formatCurrency(r.deductions.shortLeaveDeduction)}
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums text-rose-700 font-medium">
                      {formatCurrency(r.deductions.totalDeductions)}
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums font-bold text-[#0B1E3D]">
                      {formatCurrency(r.netSalary)}
                      {r.adjustments?.length > 0 ? (
                        <p className="text-[10px] font-normal text-sky-600">
                          {r.adjustments.length} adj.
                        </p>
                      ) : null}
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex flex-col gap-1">
                        <Badge
                          variant={
                            r.status === "finalized"
                              ? "navy"
                              : r.status === "reviewed"
                                ? "cyan"
                                : "warning"
                          }
                        >
                          {r.status === "finalized" ? <Lock className="h-3 w-3" /> : null}
                          {r.status}
                        </Badge>
                        <Badge
                          variant={
                            r.paymentStatus === "paid"
                              ? "success"
                              : r.paymentStatus === "processed"
                                ? "indigo"
                                : "default"
                          }
                        >
                          {r.paymentStatus}
                        </Badge>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex flex-wrap justify-end gap-1.5">
                        {r.status !== "finalized" ? (
                          <>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setEditRow(r);
                                setDraftForm({
                                  incentives: String(r.earnings.incentives),
                                  bonus: String(r.earnings.bonus),
                                  overtimeHours: String(r.metrics.overtimeHours),
                                  otherDeductions: String(r.deductions.otherDeductions),
                                  remarks: "",
                                });
                              }}
                            >
                              <Edit3 className="h-3.5 w-3.5" /> Edit
                            </Button>
                            <Button size="sm" variant="primary" onClick={() => handleFinalize(r)}>
                              <Lock className="h-3.5 w-3.5" /> Finalize
                            </Button>
                          </>
                        ) : (
                          <>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => setAdjustRow(r)}
                            >
                              <PlusCircle className="h-3.5 w-3.5" /> Adjust
                            </Button>
                            {r.paymentStatus !== "paid" ? (
                              <Button
                                size="sm"
                                variant="success"
                                onClick={() => handleMarkPaid(r)}
                              >
                                Mark Paid
                              </Button>
                            ) : null}
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Edit Draft Modal */}
      <Dialog open={!!editRow} onOpenChange={() => setEditRow(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Review & Edit Draft Payroll</DialogTitle>
            <DialogDescription>
              {editRow?.employee?.fullName} • {formatMonthLabel(month)}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveDraft} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="p-inc">Incentives (₹)</Label>
                <Input
                  id="p-inc"
                  type="number"
                  min="0"
                  step="0.01"
                  value={draftForm.incentives}
                  onChange={(e) => setDraftForm({ ...draftForm, incentives: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="p-bon">Bonus (₹)</Label>
                <Input
                  id="p-bon"
                  type="number"
                  min="0"
                  step="0.01"
                  value={draftForm.bonus}
                  onChange={(e) => setDraftForm({ ...draftForm, bonus: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="p-ot">Overtime Hours</Label>
                <Input
                  id="p-ot"
                  type="number"
                  min="0"
                  step="0.5"
                  value={draftForm.overtimeHours}
                  onChange={(e) => setDraftForm({ ...draftForm, overtimeHours: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="p-od">Other Deductions (₹)</Label>
                <Input
                  id="p-od"
                  type="number"
                  min="0"
                  step="0.01"
                  value={draftForm.otherDeductions}
                  onChange={(e) => setDraftForm({ ...draftForm, otherDeductions: e.target.value })}
                />
              </div>
            </div>
            <div className="space-y-1">
              <Label htmlFor="p-rem">Remarks</Label>
              <Input
                id="p-rem"
                value={draftForm.remarks}
                onChange={(e) => setDraftForm({ ...draftForm, remarks: e.target.value })}
              />
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setEditRow(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={saving}>
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                Save Draft
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Post-Finalization Authorized Adjustment Modal */}
      <Dialog open={!!adjustRow} onOpenChange={() => setAdjustRow(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Authorized Payroll Adjustment</DialogTitle>
            <DialogDescription>
              Finalized payroll snapshots are locked. This adjustment will be recorded permanently
              in the audit log and appended to the salary slip.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleApplyAdjustment} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="adj-type">Type</Label>
                <SelectNative
                  id="adj-type"
                  value={adjustForm.type}
                  onChange={(e) =>
                    setAdjustForm({ ...adjustForm, type: e.target.value as "earning" | "deduction" })
                  }
                >
                  <option value="earning">Addition (+ Earning)</option>
                  <option value="deduction">Deduction (- Amount)</option>
                </SelectNative>
              </div>
              <div className="space-y-1">
                <Label htmlFor="adj-amt">Amount (₹) *</Label>
                <Input
                  id="adj-amt"
                  type="number"
                  min="1"
                  step="0.01"
                  required
                  value={adjustForm.amount}
                  onChange={(e) => setAdjustForm({ ...adjustForm, amount: e.target.value })}
                />
              </div>
            </div>
            <div className="space-y-1">
              <Label htmlFor="adj-label">Label *</Label>
              <Input
                id="adj-label"
                required
                placeholder="e.g., Arrear correction / Advance recovery"
                value={adjustForm.label}
                onChange={(e) => setAdjustForm({ ...adjustForm, label: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="adj-reason">Mandatory Audit Reason *</Label>
              <Input
                id="adj-reason"
                required
                minLength={3}
                placeholder="Why is this finalized payroll being adjusted?"
                value={adjustForm.reason}
                onChange={(e) => setAdjustForm({ ...adjustForm, reason: e.target.value })}
              />
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setAdjustRow(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={saving}>
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                Apply Adjustment
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
