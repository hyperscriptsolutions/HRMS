"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { Check, X, Edit3, Clock, Loader2, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import { PageHeader, LoadingState, EmptyState, ErrorBanner } from "@/components/ui/feedback";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, Label } from "@/components/ui/form-controls";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { apiFetch } from "@/lib/api-client";
import { currentMonthISO, formatDisplayDate, formatMinutesAsDuration } from "@/lib/format";

interface ShortLeaveRow {
  _id: string;
  employee: { _id: string; fullName: string; employeeCode: string; department: string };
  date: string;
  month: string;
  fromTime: string;
  toTime: string;
  durationMinutes: number;
  reason: string;
  status: "pending" | "approved" | "rejected";
  category: "within_allowance" | "exceeding_allowance" | "unapproved";
  deductionMinutes: number;
  reviewNote?: string;
  reviewedByName?: string;
}

interface ShortLeavePolicy {
  monthlyLimit: number;
  maxHoursPerLeave: number;
  deductAfterLimit: boolean;
  deductionMode: string;
  fixedDeductionAmount: number;
}

export default function AdminShortLeavesPage() {
  const [requests, setRequests] = useState<ShortLeaveRow[]>([]);
  const [policy, setPolicy] = useState<ShortLeavePolicy | null>(null);
  const [month, setMonth] = useState(currentMonthISO());
  const [statusFilter, setStatusFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [modifyTarget, setModifyTarget] = useState<ShortLeaveRow | null>(null);
  const [modFrom, setModFrom] = useState("");
  const [modTo, setModTo] = useState("");
  const [modReason, setModReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const qs = new URLSearchParams({ month });
      if (statusFilter !== "all") qs.set("status", statusFilter);
      const res = await apiFetch<{ requests: ShortLeaveRow[]; policy: ShortLeavePolicy }>(
        `/api/short-leaves?${qs.toString()}`
      );
      setRequests(res.data.requests);
      setPolicy(res.data.policy);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load short leaves.");
    } finally {
      setLoading(false);
    }
  }, [month, statusFilter]);

  useEffect(() => {
    load();
  }, [load]);

  const handleAction = async (id: string, action: "approve" | "reject") => {
    try {
      await apiFetch(`/api/short-leaves/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ action }),
      });
      toast.success(`Short leave ${action === "approve" ? "approved" : "rejected"}.`);
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Action failed.");
    }
  };

  const handleModify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modifyTarget) return;
    setSubmitting(true);
    try {
      await apiFetch(`/api/short-leaves/${modifyTarget._id}`, {
        method: "PATCH",
        body: JSON.stringify({
          action: "modify",
          fromTime: modFrom,
          toTime: modTo,
          reason: modReason,
        }),
      });
      toast.success("Short leave timings modified and policy recalculated.");
      setModifyTarget(null);
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Modification failed.");
    } finally {
      setSubmitting(false);
    }
  };

  const categoryBadge = (cat: string) => {
    if (cat === "within_allowance") return <Badge variant="success">Within Allowance</Badge>;
    if (cat === "exceeding_allowance") return <Badge variant="warning">Exceeding Allowance</Badge>;
    return <Badge variant="danger">Unapproved</Badge>;
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Short Leave Management"
        description="Approve, reject, or modify employee short-leave permissions under the company allowance policy."
        actions={
          <Button asChild variant="outline" size="sm">
            <Link href="/admin/settings">Configure Policy</Link>
          </Button>
        }
      />

      {policy ? (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-sky-200 bg-sky-50/70 px-4 py-3 text-xs text-slate-700">
          <ShieldAlert className="h-4 w-4 text-sky-600 shrink-0" />
          <span>
            <strong>Active Policy:</strong> {policy.monthlyLimit} free short leave(s)/month • Max{" "}
            {policy.maxHoursPerLeave}h each • Excess deduction:{" "}
            <strong>
              {policy.deductAfterLimit
                ? policy.deductionMode.replace(/_/g, " ")
                : "Disabled"}
            </strong>
          </span>
        </div>
      ) : null}

      <Card className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {["all", "pending", "approved", "rejected"].map((s) => (
              <Button
                key={s}
                size="sm"
                variant={statusFilter === s ? "default" : "outline"}
                onClick={() => setStatusFilter(s)}
                className="capitalize"
              >
                {s}
              </Button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <Label htmlFor="sl-month">Month</Label>
            <Input
              id="sl-month"
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="h-9 w-44"
            />
          </div>
        </div>
      </Card>

      {loading ? (
        <LoadingState />
      ) : error ? (
        <ErrorBanner message={error} onRetry={load} />
      ) : requests.length === 0 ? (
        <EmptyState
          icon={<Clock className="h-6 w-6" />}
          title="No short leave requests"
          description="No short leave requests recorded for this filter and month."
        />
      ) : (
        <Card className="overflow-hidden">
          <div tabIndex={0} role="region" aria-label="Short leave requests" className="hs-table-wrapper">
            <table className="min-w-[880px] text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-600">
                <tr>
                  <th className="border-b px-4 py-3">Employee</th>
                  <th className="border-b px-4 py-3">Date & Time</th>
                  <th className="border-b px-4 py-3">Duration</th>
                  <th className="border-b px-4 py-3">Allowance Category</th>
                  <th className="border-b px-4 py-3">Reason</th>
                  <th className="border-b px-4 py-3">Status</th>
                  <th className="border-b px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {requests.map((sl) => (
                  <tr key={sl._id} className="hover:bg-slate-50/70">
                    <th scope="row" className="px-4 py-3 font-normal bg-white">
                      <p className="font-semibold text-slate-900">{sl.employee?.fullName}</p>
                      <p className="text-xs text-slate-500">{sl.employee?.employeeCode}</p>
                    </th>
                    <td className="px-4 py-3 text-xs whitespace-nowrap">
                      <p className="font-medium text-slate-900">{formatDisplayDate(sl.date)}</p>
                      <p className="text-slate-500">
                        {sl.fromTime} – {sl.toTime}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-xs font-semibold">
                      {formatMinutesAsDuration(sl.durationMinutes)}
                      {sl.deductionMinutes > 0 ? (
                        <p className="text-[11px] font-normal text-rose-600">
                          Excess: {formatMinutesAsDuration(sl.deductionMinutes)}
                        </p>
                      ) : null}
                    </td>
                    <td className="px-4 py-3">{categoryBadge(sl.category)}</td>
                    <td className="px-4 py-3 text-xs text-slate-600 max-w-xs">{sl.reason}</td>
                    <td className="px-4 py-3">
                      <Badge
                        variant={
                          sl.status === "approved"
                            ? "success"
                            : sl.status === "rejected"
                              ? "danger"
                              : "warning"
                        }
                      >
                        {sl.status}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex gap-1">
                        {sl.status === "pending" ? (
                          <>
                            <Button
                              size="sm"
                              variant="success"
                              onClick={() => handleAction(sl._id, "approve")}
                            >
                              <Check className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              size="sm"
                              variant="destructive"
                              onClick={() => handleAction(sl._id, "reject")}
                            >
                              <X className="h-3.5 w-3.5" />
                            </Button>
                          </>
                        ) : null}
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setModifyTarget(sl);
                            setModFrom(sl.fromTime);
                            setModTo(sl.toTime);
                            setModReason("");
                          }}
                          title="Modify time window"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Dialog open={!!modifyTarget} onOpenChange={() => setModifyTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Modify Short Leave Time</DialogTitle>
            <DialogDescription>
              Adjustments are recorded with a full modification history and recalculate excess minutes.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleModify} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="mod-from">From Time</Label>
                <Input
                  id="mod-from"
                  type="time"
                  required
                  value={modFrom}
                  onChange={(e) => setModFrom(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="mod-to">To Time</Label>
                <Input
                  id="mod-to"
                  type="time"
                  required
                  value={modTo}
                  onChange={(e) => setModTo(e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-1">
              <Label htmlFor="mod-reason">Modification Reason *</Label>
              <Input
                id="mod-reason"
                required
                placeholder="e.g., Adjusted per actual exit time"
                value={modReason}
                onChange={(e) => setModReason(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setModifyTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={submitting}>
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                Save Adjustment
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
