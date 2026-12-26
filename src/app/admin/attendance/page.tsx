"use client";

import React, { useEffect, useState, useCallback } from "react";
import { Save, CheckCheck, Download, Calendar, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { PageHeader, LoadingState, ErrorBanner } from "@/components/ui/feedback";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, Label, SelectNative } from "@/components/ui/form-controls";
import { apiFetch } from "@/lib/api-client";
import { ATTENDANCE_STATUS_META } from "@/lib/constants";
import { currentMonthISO, formatMinutesAsDuration, todayISO } from "@/lib/format";

interface EmployeeLite {
  _id: string;
  employeeCode: string;
  fullName: string;
  department: string;
  designation: string;
  shiftStart: string;
  shiftEnd: string;
}

interface AttendanceRec {
  _id: string;
  employee: EmployeeLite | string;
  date: string;
  status: string;
  checkIn?: string;
  checkOut?: string;
  workingMinutes: number;
  lateMinutes: number;
  earlyDepartureMinutes: number;
  remarks?: string;
}

interface DraftRow {
  employeeId: string;
  existingId?: string;
  fullName: string;
  employeeCode: string;
  department: string;
  status: string;
  checkIn: string;
  checkOut: string;
  remarks: string;
  reason: string;
  lateMinutes: number;
  workingMinutes: number;
  isDirty: boolean;
}

interface SummaryRow {
  employee: EmployeeLite;
  scheduledWorkingDays: number;
  present: number;
  absent: number;
  halfDay: number;
  shortLeave: number;
  approvedLeave: number;
  lateArrivals: number;
  totalWorkingHours: number;
  attendancePercentage: number;
}

export default function AdminAttendancePage() {
  const [mode, setMode] = useState<"daily" | "summary">("daily");
  const [date, setDate] = useState(todayISO());
  const [month, setMonth] = useState(currentMonthISO());
  const [rows, setRows] = useState<DraftRow[]>([]);
  const [summaries, setSummaries] = useState<SummaryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const loadDaily = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [empRes, attRes] = await Promise.all([
        apiFetch<EmployeeLite[]>("/api/employees?status=active&limit=100"),
        apiFetch<AttendanceRec[]>(`/api/attendance?date=${date}`),
      ]);
      const attMap = new Map<string, AttendanceRec>();
      for (const rec of attRes.data) {
        const eid = typeof rec.employee === "string" ? rec.employee : rec.employee._id;
        attMap.set(eid, rec);
      }
      setRows(
        empRes.data.map((emp) => {
          const rec = attMap.get(emp._id);
          return {
            employeeId: emp._id,
            existingId: rec?._id,
            fullName: emp.fullName,
            employeeCode: emp.employeeCode,
            department: emp.department,
            status: rec?.status || "present",
            checkIn: rec?.checkIn ?? emp.shiftStart ?? "09:30",
            checkOut: rec?.checkOut ?? emp.shiftEnd ?? "18:30",
            remarks: rec?.remarks || "",
            reason: "",
            lateMinutes: rec?.lateMinutes || 0,
            workingMinutes: rec?.workingMinutes || 0,
            isDirty: !rec,
          };
        })
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load attendance.");
    } finally {
      setLoading(false);
    }
  }, [date]);

  const loadSummary = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await apiFetch<SummaryRow[]>(`/api/attendance/summary?month=${month}`);
      setSummaries(res.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load monthly summary.");
    } finally {
      setLoading(false);
    }
  }, [month]);

  useEffect(() => {
    if (mode === "daily") loadDaily();
    else loadSummary();
  }, [mode, loadDaily, loadSummary]);

  const updateRow = (employeeId: string, patch: Partial<DraftRow>) => {
    setRows((prev) =>
      prev.map((r) => (r.employeeId === employeeId ? { ...r, ...patch, isDirty: true } : r))
    );
  };

  const markAllStatus = (status: string) => {
    setRows((prev) =>
      prev.map((r) => ({
        ...r,
        status,
        checkIn: status === "present" || status === "short_leave" ? r.checkIn || "09:30" : "",
        checkOut: status === "present" || status === "short_leave" ? r.checkOut || "18:30" : "",
        reason: r.existingId ? "Bulk status mark by Admin" : "",
        isDirty: true,
      }))
    );
  };

  const handleBulkSave = async () => {
    setSaving(true);
    try {
      const res = await apiFetch<{ createdCount: number; updatedCount: number }>(
        "/api/attendance/bulk",
        {
          method: "POST",
          body: JSON.stringify({
            date,
            entries: rows.map((r) => ({
              employeeId: r.employeeId,
              status: r.status,
              checkIn:
                r.status === "present" || r.status === "half_day" || r.status === "short_leave"
                  ? r.checkIn
                  : "",
              checkOut:
                r.status === "present" || r.status === "half_day" || r.status === "short_leave"
                  ? r.checkOut
                  : "",
              remarks: r.remarks,
              reason: r.reason || (r.existingId ? "Updated by Admin" : "Initial daily mark"),
            })),
          }),
        }
      );
      toast.success(
        `Saved ${date}: ${res.data.createdCount} created, ${res.data.updatedCount} updated.`
      );
      loadDaily();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save attendance.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Attendance Management"
        description="Mark daily attendance, enter check-in/out times, bulk update, and export monthly reports."
        actions={
          <>
            <a
              href={`/api/reports/attendance?month=${mode === "daily" ? date.slice(0, 7) : month}&format=xlsx`}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5" /> Excel
            </a>
            <a
              href={`/api/reports/attendance?month=${mode === "daily" ? date.slice(0, 7) : month}&format=pdf`}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5" /> PDF
            </a>
          </>
        }
      />

      {/* Mode toggle + Date/Month picker */}
      <Card className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Button
              variant={mode === "daily" ? "default" : "outline"}
              size="sm"
              onClick={() => setMode("daily")}
            >
              Daily Marking
            </Button>
            <Button
              variant={mode === "summary" ? "default" : "outline"}
              size="sm"
              onClick={() => setMode("summary")}
            >
              Monthly Summary
            </Button>
          </div>

          {mode === "daily" ? (
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-2">
                <Label htmlFor="att-date" className="whitespace-nowrap">
                  <Calendar className="inline h-3.5 w-3.5 mr-1" /> Date
                </Label>
                <Input
                  id="att-date"
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-40 h-9"
                />
              </div>
              <Button variant="outline" size="sm" onClick={() => markAllStatus("present")}>
                <CheckCheck className="h-3.5 w-3.5" /> Mark All Present
              </Button>
              <Button variant="outline" size="sm" onClick={() => markAllStatus("weekly_off")}>
                Weekly Off
              </Button>
              <Button variant="outline" size="sm" onClick={() => markAllStatus("holiday")}>
                Holiday
              </Button>
              <Button variant="primary" size="sm" onClick={handleBulkSave} disabled={saving || rows.length === 0}>
                {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                Save Attendance
              </Button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Label htmlFor="att-month">Month</Label>
              <Input
                id="att-month"
                type="month"
                value={month}
                onChange={(e) => setMonth(e.target.value)}
                className="w-44 h-9"
              />
            </div>
          )}
        </div>
      </Card>

      {loading ? (
        <LoadingState />
      ) : error ? (
        <ErrorBanner message={error} onRetry={mode === "daily" ? loadDaily : loadSummary} />
      ) : mode === "daily" ? (
        <Card className="overflow-hidden">
          <div tabIndex={0} role="region" aria-label="Daily attendance sheet" className="hs-table-wrapper">
            <table className="min-w-[920px] text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-600">
                <tr>
                  <th className="border-b px-4 py-3">Employee</th>
                  <th className="border-b px-4 py-3">Status</th>
                  <th className="border-b px-4 py-3">Check-In</th>
                  <th className="border-b px-4 py-3">Check-Out</th>
                  <th className="border-b px-4 py-3">Duration / Late</th>
                  <th className="border-b px-4 py-3">Remarks / Edit Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((r) => {
                  const meta = ATTENDANCE_STATUS_META[r.status];
                  return (
                    <tr key={r.employeeId} className="hover:bg-slate-50/70">
                      <th scope="row" className="px-4 py-2.5 font-normal bg-white">
                        <p className="font-semibold text-slate-900">{r.fullName}</p>
                        <p className="text-xs text-slate-500">
                          {r.employeeCode} • {r.department}
                        </p>
                      </th>
                      <td className="px-4 py-2.5">
                        <SelectNative
                          aria-label={`Status for ${r.fullName}`}
                          value={r.status}
                          onChange={(e) => updateRow(r.employeeId, { status: e.target.value })}
                          className={`h-9 w-40 text-xs font-medium ${meta?.bg || ""} ${meta?.color || ""}`}
                        >
                          {Object.entries(ATTENDANCE_STATUS_META).map(([k, v]) => (
                            <option key={k} value={k}>
                              {v.label}
                            </option>
                          ))}
                        </SelectNative>
                      </td>
                      <td className="px-4 py-2.5">
                        <Input
                          type="time"
                          aria-label={`Check-in for ${r.fullName}`}
                          className="h-9 w-28 text-xs"
                          disabled={
                            !["present", "half_day", "short_leave"].includes(r.status)
                          }
                          value={r.checkIn}
                          onChange={(e) => updateRow(r.employeeId, { checkIn: e.target.value })}
                        />
                      </td>
                      <td className="px-4 py-2.5">
                        <Input
                          type="time"
                          aria-label={`Check-out for ${r.fullName}`}
                          className="h-9 w-28 text-xs"
                          disabled={
                            !["present", "half_day", "short_leave"].includes(r.status)
                          }
                          value={r.checkOut}
                          onChange={(e) => updateRow(r.employeeId, { checkOut: e.target.value })}
                        />
                      </td>
                      <td className="px-4 py-2.5 text-xs">
                        {r.existingId ? (
                          <div className="space-y-0.5">
                            <p className="text-slate-700 font-medium">
                              {formatMinutesAsDuration(r.workingMinutes)}
                            </p>
                            {r.lateMinutes > 0 ? (
                              <Badge variant="warning">Late {r.lateMinutes}m</Badge>
                            ) : (
                              <span className="text-emerald-600">On time</span>
                            )}
                          </div>
                        ) : (
                          <Badge variant="default">Unsaved</Badge>
                        )}
                      </td>
                      <td className="px-4 py-2.5">
                        <Input
                          placeholder={r.existingId ? "Edit reason / remarks" : "Optional remarks"}
                          className="h-9 text-xs min-w-[200px]"
                          value={r.remarks}
                          onChange={(e) =>
                            updateRow(r.employeeId, { remarks: e.target.value, reason: e.target.value })
                          }
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <div tabIndex={0} role="region" aria-label="Monthly attendance summary" className="hs-table-wrapper">
            <table className="min-w-[820px] text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-600">
                <tr>
                  <th className="border-b px-4 py-3">Employee</th>
                  <th className="border-b px-4 py-3 text-center">Present</th>
                  <th className="border-b px-4 py-3 text-center">Half Day</th>
                  <th className="border-b px-4 py-3 text-center">Short Leave</th>
                  <th className="border-b px-4 py-3 text-center">Approved Leave</th>
                  <th className="border-b px-4 py-3 text-center">Absent</th>
                  <th className="border-b px-4 py-3 text-center">Late</th>
                  <th className="border-b px-4 py-3 text-right">Hours</th>
                  <th className="border-b px-4 py-3 text-right">Attendance %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {summaries.map((s) => (
                  <tr key={s.employee._id} className="hover:bg-slate-50/70">
                    <th scope="row" className="px-4 py-3 font-normal bg-white">
                      <p className="font-semibold text-slate-900">{s.employee.fullName}</p>
                      <p className="text-xs text-slate-500">
                        {s.employee.employeeCode} • {s.employee.department}
                      </p>
                    </th>
                    <td className="px-4 py-3 text-center font-medium text-emerald-700">{s.present}</td>
                    <td className="px-4 py-3 text-center text-amber-700">{s.halfDay}</td>
                    <td className="px-4 py-3 text-center text-sky-700">{s.shortLeave}</td>
                    <td className="px-4 py-3 text-center text-indigo-700">{s.approvedLeave}</td>
                    <td className="px-4 py-3 text-center font-medium text-rose-700">{s.absent}</td>
                    <td className="px-4 py-3 text-center text-slate-600">{s.lateArrivals}</td>
                    <td className="px-4 py-3 text-right tabular-nums text-slate-700">
                      {s.totalWorkingHours}h
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Badge
                        variant={
                          s.attendancePercentage >= 90
                            ? "success"
                            : s.attendancePercentage >= 75
                              ? "warning"
                              : "danger"
                        }
                      >
                        {s.attendancePercentage}%
                      </Badge>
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
