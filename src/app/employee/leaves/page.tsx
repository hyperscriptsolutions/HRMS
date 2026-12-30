"use client";

import React, { useEffect, useState, useCallback } from "react";
import { Plus, Clock, CalendarOff, Loader2, XCircle } from "lucide-react";
import { toast } from "sonner";
import { PageHeader, LoadingState, ErrorBanner } from "@/components/ui/feedback";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, Label, SelectNative, Textarea } from "@/components/ui/form-controls";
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
import { formatDisplayDate, formatMinutesAsDuration, todayISO } from "@/lib/format";

interface LeaveBalance {
  type: string;
  label: string;
  total: number | null;
  used: number;
  remaining: number | null;
}

interface LeaveRow {
  _id: string;
  leaveType: string;
  startDate: string;
  endDate: string;
  numberOfDays: number;
  reason: string;
  isPaid: boolean;
  status: string;
  reviewNote?: string;
}

interface ShortLeaveRow {
  _id: string;
  date: string;
  fromTime: string;
  toTime: string;
  durationMinutes: number;
  reason: string;
  status: string;
  category: string;
  reviewNote?: string;
}

export default function EmployeeLeavesPage() {
  const [balances, setBalances] = useState<LeaveBalance[]>([]);
  const [leaves, setLeaves] = useState<LeaveRow[]>([]);
  const [shortLeaves, setShortLeaves] = useState<ShortLeaveRow[]>([]);
  const [slPolicy, setSlPolicy] = useState<{ monthlyLimit: number; maxHoursPerLeave: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [leaveOpen, setLeaveOpen] = useState(false);
  const [slOpen, setSlOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [lvForm, setLvForm] = useState({
    leaveType: "paid",
    startDate: todayISO(),
    endDate: todayISO(),
    reason: "",
  });
  const [slForm, setSlForm] = useState({
    date: todayISO(),
    fromTime: "15:00",
    toTime: "17:00",
    reason: "",
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [balRes, lvRes, slRes] = await Promise.all([
        apiFetch<{ balances: LeaveBalance[] }>("/api/leaves/balance"),
        apiFetch<LeaveRow[]>("/api/leaves"),
        apiFetch<{ requests: ShortLeaveRow[]; policy: { monthlyLimit: number; maxHoursPerLeave: number } }>(
          "/api/short-leaves"
        ),
      ]);
      setBalances(balRes.data.balances);
      setLeaves(lvRes.data);
      setShortLeaves(slRes.data.requests);
      setSlPolicy(slRes.data.policy);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load leaves.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const applyLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch("/api/leaves", { method: "POST", body: JSON.stringify(lvForm) });
      toast.success("Leave request submitted for HR approval.");
      setLeaveOpen(false);
      setLvForm({ leaveType: "paid", startDate: todayISO(), endDate: todayISO(), reason: "" });
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to submit leave.");
    } finally {
      setSaving(false);
    }
  };

  const applyShortLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch("/api/short-leaves", { method: "POST", body: JSON.stringify(slForm) });
      toast.success("Short leave request submitted.");
      setSlOpen(false);
      setSlForm({ date: todayISO(), fromTime: "15:00", toTime: "17:00", reason: "" });
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to submit short leave.");
    } finally {
      setSaving(false);
    }
  };

  const cancelLeave = async (id: string) => {
    try {
      await apiFetch(`/api/leaves/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ action: "cancel" }),
      });
      toast.success("Pending leave cancelled.");
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not cancel.");
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Leaves & Short Leaves"
        description="Apply for full-day or short leaves, check monthly balances, and track HR approval status."
        actions={
          <>
            <Button variant="outline" onClick={() => setSlOpen(true)}>
              <Clock className="h-4 w-4" /> Apply Short Leave
            </Button>
            <Button variant="primary" onClick={() => setLeaveOpen(true)}>
              <Plus className="h-4 w-4" /> Apply Full-Day Leave
            </Button>
          </>
        }
      />

      {loading ? (
        <LoadingState />
      ) : error ? (
        <ErrorBanner message={error} onRetry={load} />
      ) : (
        <>
          {/* Monthly Leave Balance Cards */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {balances.map((b) => (
              <Card key={b.type} className="p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  {b.label}
                </p>
                <p className="mt-1.5 text-2xl font-bold text-[#0B1E3D]">
                  {b.remaining !== null ? `${b.remaining}` : b.used}
                  <span className="ml-1 text-xs font-normal text-slate-500">
                    {b.remaining !== null ? `/ ${b.total} left this month` : "used this month"}
                  </span>
                </p>
              </Card>
            ))}
          </div>

          {slPolicy ? (
            <div className="rounded-xl border border-sky-200 bg-sky-50/70 px-4 py-3 text-xs text-slate-700">
              <strong>Short Leave Allowance:</strong> {slPolicy.monthlyLimit} approved short leave(s)
              per month (up to {slPolicy.maxHoursPerLeave}h each). Excess approved short leaves may
              attract salary deductions per company policy.
            </div>
          ) : null}

          <div className="grid gap-6 lg:grid-cols-2">
            {/* Full-Day Leaves */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <CalendarOff className="h-4 w-4 text-indigo-600" /> Full-Day Leave History
                </CardTitle>
                <CardDescription>{leaves.length} request(s)</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {leaves.length === 0 ? (
                  <p className="py-6 text-center text-xs text-slate-500">No full-day leave requests yet.</p>
                ) : (
                  leaves.map((lv) => (
                    <div key={lv._id} className="rounded-lg border border-slate-200 p-3 text-xs space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900">
                          {LEAVE_TYPE_LABELS[lv.leaveType] || lv.leaveType} ({lv.numberOfDays}d)
                        </span>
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
                      </div>
                      <p className="text-slate-600">
                        {formatDisplayDate(lv.startDate)} → {formatDisplayDate(lv.endDate)} •{" "}
                        {lv.isPaid ? "Paid" : "Unpaid"}
                      </p>
                      <p className="text-slate-500">{lv.reason}</p>
                      {lv.reviewNote ? (
                        <p className="text-sky-700">HR Note: {lv.reviewNote}</p>
                      ) : null}
                      {lv.status === "pending" ? (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 px-2 text-rose-600 hover:bg-rose-50"
                          onClick={() => cancelLeave(lv._id)}
                        >
                          <XCircle className="h-3.5 w-3.5" /> Cancel Request
                        </Button>
                      ) : null}
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            {/* Short Leaves */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Clock className="h-4 w-4 text-sky-600" /> Short Leave History
                </CardTitle>
                <CardDescription>{shortLeaves.length} request(s)</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {shortLeaves.length === 0 ? (
                  <p className="py-6 text-center text-xs text-slate-500">No short leave requests yet.</p>
                ) : (
                  shortLeaves.map((sl) => (
                    <div key={sl._id} className="rounded-lg border border-slate-200 p-3 text-xs space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900">
                          {formatDisplayDate(sl.date)} ({sl.fromTime}–{sl.toTime})
                        </span>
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
                      </div>
                      <p className="text-slate-600">
                        Duration: {formatMinutesAsDuration(sl.durationMinutes)} •{" "}
                        {sl.category.replace(/_/g, " ")}
                      </p>
                      <p className="text-slate-500">{sl.reason}</p>
                      {sl.reviewNote ? <p className="text-sky-700">HR Note: {sl.reviewNote}</p> : null}
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        </>
      )}

      {/* Full-Day Leave Dialog */}
      <Dialog open={leaveOpen} onOpenChange={setLeaveOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Apply for Full-Day Leave</DialogTitle>
            <DialogDescription>Submit your request for HR approval.</DialogDescription>
          </DialogHeader>
          <form onSubmit={applyLeave} className="space-y-4">
            <div className="space-y-1">
              <Label htmlFor="al-type">Leave Type</Label>
              <SelectNative
                id="al-type"
                value={lvForm.leaveType}
                onChange={(e) => setLvForm({ ...lvForm, leaveType: e.target.value })}
              >
                <option value="paid">Paid Leave</option>
                <option value="casual">Casual Leave</option>
                <option value="sick">Sick Leave</option>
                <option value="emergency">Emergency Leave</option>
                <option value="unpaid">Unpaid Leave</option>
                <option value="other">Other Leave</option>
              </SelectNative>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="al-start">Start Date *</Label>
                <Input
                  id="al-start"
                  type="date"
                  required
                  value={lvForm.startDate}
                  onChange={(e) => setLvForm({ ...lvForm, startDate: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="al-end">End Date *</Label>
                <Input
                  id="al-end"
                  type="date"
                  required
                  value={lvForm.endDate}
                  onChange={(e) => setLvForm({ ...lvForm, endDate: e.target.value })}
                />
              </div>
            </div>
            <div className="space-y-1">
              <Label htmlFor="al-reason">Reason *</Label>
              <Textarea
                id="al-reason"
                required
                minLength={3}
                value={lvForm.reason}
                onChange={(e) => setLvForm({ ...lvForm, reason: e.target.value })}
              />
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setLeaveOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={saving}>
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                Submit Request
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Short Leave Dialog */}
      <Dialog open={slOpen} onOpenChange={setSlOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Apply for Short Leave</DialogTitle>
            <DialogDescription>Request permission to step out for a few hours.</DialogDescription>
          </DialogHeader>
          <form onSubmit={applyShortLeave} className="space-y-4">
            <div className="space-y-1">
              <Label htmlFor="asl-date">Date *</Label>
              <Input
                id="asl-date"
                type="date"
                required
                value={slForm.date}
                onChange={(e) => setSlForm({ ...slForm, date: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="asl-from">From Time *</Label>
                <Input
                  id="asl-from"
                  type="time"
                  required
                  value={slForm.fromTime}
                  onChange={(e) => setSlForm({ ...slForm, fromTime: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="asl-to">To Time *</Label>
                <Input
                  id="asl-to"
                  type="time"
                  required
                  value={slForm.toTime}
                  onChange={(e) => setSlForm({ ...slForm, toTime: e.target.value })}
                />
              </div>
            </div>
            <div className="space-y-1">
              <Label htmlFor="asl-reason">Reason *</Label>
              <Textarea
                id="asl-reason"
                required
                minLength={3}
                value={slForm.reason}
                onChange={(e) => setSlForm({ ...slForm, reason: e.target.value })}
              />
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setSlOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={saving}>
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                Submit Short Leave
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
