"use client";

import React, { useEffect, useState, useCallback } from "react";
import { Check, X, CalendarOff, Loader2 } from "lucide-react";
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
import { LEAVE_TYPE_LABELS } from "@/lib/constants";
import { formatDisplayDate } from "@/lib/format";

interface LeaveRow {
  _id: string;
  employee: { _id: string; fullName: string; employeeCode: string; department: string };
  leaveType: string;
  startDate: string;
  endDate: string;
  numberOfDays: number;
  reason: string;
  status: "pending" | "approved" | "rejected" | "cancelled";
  isPaid: boolean;
  reviewedByName?: string;
  reviewNote?: string;
  createdAt: string;
}

export default function AdminLeavesPage() {
  const [leaves, setLeaves] = useState<LeaveRow[]>([]);
  const [statusFilter, setStatusFilter] = useState<"all" | "pending" | "approved" | "rejected">("pending");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [reviewTarget, setReviewTarget] = useState<{
    leave: LeaveRow;
    action: "approved" | "rejected";
  } | null>(null);
  const [reviewNote, setReviewNote] = useState("");
  const [isPaid, setIsPaid] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const qs = statusFilter === "all" ? "" : `?status=${statusFilter}`;
      const res = await apiFetch<LeaveRow[]>(`/api/leaves${qs}`);
      setLeaves(res.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load leaves.");
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    load();
  }, [load]);

  const handleConfirmReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewTarget) return;
    setSubmitting(true);
    try {
      await apiFetch(`/api/leaves/${reviewTarget.leave._id}`, {
        method: "PATCH",
        body: JSON.stringify({
          status: reviewTarget.action,
          isPaid: reviewTarget.leave.leaveType === "unpaid" ? false : isPaid,
          reviewNote,
        }),
      });
      toast.success(`Leave request ${reviewTarget.action}.`);
      setReviewTarget(null);
      setReviewNote("");
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Action failed.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Full-Day Leave Management"
        description="Review, approve, or reject employee leave requests. Approved paid leaves never cause salary deductions."
      />

      <div className="flex flex-wrap gap-2">
        {(["pending", "approved", "rejected", "all"] as const).map((s) => (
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

      {loading ? (
        <LoadingState />
      ) : error ? (
        <ErrorBanner message={error} onRetry={load} />
      ) : leaves.length === 0 ? (
        <EmptyState
          icon={<CalendarOff className="h-6 w-6" />}
          title="No leave requests"
          description={`There are no ${statusFilter === "all" ? "" : statusFilter} full-day leave requests right now.`}
        />
      ) : (
        <Card className="overflow-hidden">
          <div tabIndex={0} role="region" aria-label="Leave requests" className="hs-table-wrapper">
            <table className="min-w-[820px] text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-600">
                <tr>
                  <th className="border-b px-4 py-3">Employee</th>
                  <th className="border-b px-4 py-3">Leave Type</th>
                  <th className="border-b px-4 py-3">Date Range</th>
                  <th className="border-b px-4 py-3 text-center">Days</th>
                  <th className="border-b px-4 py-3">Reason</th>
                  <th className="border-b px-4 py-3">Status</th>
                  <th className="border-b px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {leaves.map((lv) => (
                  <tr key={lv._id} className="hover:bg-slate-50/70">
                    <th scope="row" className="px-4 py-3 font-normal bg-white">
                      <p className="font-semibold text-slate-900">{lv.employee?.fullName}</p>
                      <p className="text-xs text-slate-500">
                        {lv.employee?.employeeCode} • {lv.employee?.department}
                      </p>
                    </th>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-800">
                        {LEAVE_TYPE_LABELS[lv.leaveType] || lv.leaveType}
                      </p>
                      <Badge variant={lv.isPaid ? "cyan" : "warning"}>
                        {lv.isPaid ? "Paid" : "Unpaid"}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700 whitespace-nowrap">
                      {formatDisplayDate(lv.startDate)} → {formatDisplayDate(lv.endDate)}
                    </td>
                    <td className="px-4 py-3 text-center font-semibold">{lv.numberOfDays}</td>
                    <td className="px-4 py-3 text-xs text-slate-600 max-w-xs">
                      <p>{lv.reason}</p>
                      {lv.reviewNote ? (
                        <p className="mt-1 text-slate-400">Admin note: {lv.reviewNote}</p>
                      ) : null}
                    </td>
                    <td className="px-4 py-3">
                      <Badge
                        variant={
                          lv.status === "approved"
                            ? "success"
                            : lv.status === "rejected"
                              ? "danger"
                              : lv.status === "pending"
                                ? "warning"
                                : "default"
                        }
                      >
                        {lv.status}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {lv.status === "pending" ? (
                        <div className="inline-flex gap-1.5">
                          <Button
                            size="sm"
                            variant="success"
                            onClick={() => {
                              setIsPaid(lv.leaveType !== "unpaid");
                              setReviewNote("");
                              setReviewTarget({ leave: lv, action: "approved" });
                            }}
                          >
                            <Check className="h-3.5 w-3.5" /> Approve
                          </Button>
                          <Button
                            size="sm"
                            variant="destructive"
                            onClick={() => {
                              setReviewNote("");
                              setReviewTarget({ leave: lv, action: "rejected" });
                            }}
                          >
                            <X className="h-3.5 w-3.5" /> Reject
                          </Button>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">{lv.reviewedByName || "—"}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Dialog open={!!reviewTarget} onOpenChange={() => setReviewTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {reviewTarget?.action === "approved" ? "Approve Leave Request" : "Reject Leave Request"}
            </DialogTitle>
            <DialogDescription>
              {reviewTarget?.leave.employee?.fullName} • {reviewTarget?.leave.numberOfDays} day(s) (
              {reviewTarget?.leave.startDate} to {reviewTarget?.leave.endDate})
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleConfirmReview} className="space-y-4">
            {reviewTarget?.action === "approved" && reviewTarget.leave.leaveType !== "unpaid" ? (
              <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isPaid}
                  onChange={(e) => setIsPaid(e.target.checked)}
                  className="h-4 w-4 accent-sky-600"
                />
                Treat as Paid Leave (no salary deduction)
              </label>
            ) : null}
            <div className="space-y-1">
              <Label htmlFor="lv-note">Review Note (optional)</Label>
              <Input
                id="lv-note"
                value={reviewNote}
                onChange={(e) => setReviewNote(e.target.value)}
                placeholder="Add a note for the employee"
              />
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setReviewTarget(null)}>
                Cancel
              </Button>
              <Button
                type="submit"
                variant={reviewTarget?.action === "approved" ? "success" : "destructive"}
                disabled={submitting}
              >
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                Confirm {reviewTarget?.action === "approved" ? "Approval" : "Rejection"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
