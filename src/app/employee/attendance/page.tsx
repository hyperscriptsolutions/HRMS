"use client";

import React, { useEffect, useState, useCallback } from "react";
import { CalendarCheck, Clock, AlertTriangle, Percent } from "lucide-react";
import { PageHeader, StatCard, LoadingState, ErrorBanner } from "@/components/ui/feedback";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input, Label } from "@/components/ui/form-controls";
import { apiFetch } from "@/lib/api-client";
import { ATTENDANCE_STATUS_META } from "@/lib/constants";
import {
  currentMonthISO,
  dayjs,
  formatDisplayDate,
  formatMinutesAsDuration,
  formatMonthLabel,
  getMonthDates,
} from "@/lib/format";

interface AttRecord {
  _id: string;
  date: string;
  status: string;
  checkIn?: string;
  checkOut?: string;
  workingMinutes: number;
  lateMinutes: number;
  earlyDepartureMinutes: number;
  remarks?: string;
}

interface AttSummary {
  present: number;
  absent: number;
  halfDay: number;
  shortLeave: number;
  approvedLeave: number;
  lateArrivals: number;
  earlyDepartures: number;
  totalWorkingHours: number;
  attendancePercentage: number;
}

export default function EmployeeAttendancePage() {
  const [month, setMonth] = useState(currentMonthISO());
  const [records, setRecords] = useState<AttRecord[]>([]);
  const [summary, setSummary] = useState<AttSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [recRes, sumRes] = await Promise.all([
        apiFetch<AttRecord[]>(`/api/attendance?month=${month}`),
        apiFetch<AttSummary[]>(`/api/attendance/summary?month=${month}`),
      ]);
      setRecords(recRes.data);
      setSummary(sumRes.data[0] || null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load attendance.");
    } finally {
      setLoading(false);
    }
  }, [month]);

  useEffect(() => {
    load();
  }, [load]);

  const byDate = new Map(records.map((r) => [r.date, r]));
  const monthDates = getMonthDates(month);
  const firstDayOffset = monthDates.length ? dayjs(monthDates[0]).day() : 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Attendance"
        description={`View-only attendance calendar and working hours for ${formatMonthLabel(month)}.`}
        actions={
          <div className="flex items-center gap-2">
            <Label htmlFor="my-att-month">Month</Label>
            <Input
              id="my-att-month"
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="h-9 w-44"
            />
          </div>
        }
      />

      {loading ? (
        <LoadingState />
      ) : error ? (
        <ErrorBanner message={error} onRetry={load} />
      ) : (
        <>
          {summary ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard
                label="Attendance %"
                value={`${summary.attendancePercentage}%`}
                sublabel={`${summary.present} present • ${summary.halfDay} half day`}
                icon={<Percent className="h-5 w-5" />}
                accent="emerald"
              />
              <StatCard
                label="Working Hours"
                value={`${summary.totalWorkingHours}h`}
                sublabel={`${summary.shortLeave} short leave • ${summary.approvedLeave} paid leave`}
                icon={<Clock className="h-5 w-5" />}
                accent="cyan"
              />
              <StatCard
                label="Late Arrivals"
                value={summary.lateArrivals}
                sublabel={`${summary.earlyDepartures} early departures`}
                icon={<AlertTriangle className="h-5 w-5" />}
                accent="amber"
              />
              <StatCard
                label="Absent Days"
                value={summary.absent}
                sublabel={formatMonthLabel(month)}
                icon={<CalendarCheck className="h-5 w-5" />}
                accent="rose"
              />
            </div>
          ) : null}

          {/* Monthly Calendar Grid */}
          <Card>
            <CardHeader>
              <CardTitle>Monthly Calendar — {formatMonthLabel(month)}</CardTitle>
              <CardDescription>Attendance records are read-only and managed by HR.</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-semibold uppercase text-slate-500 mb-2">
                {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
                  <div key={d} className="py-1">
                    {d}
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-1.5">
                {Array.from({ length: firstDayOffset }).map((_, i) => (
                  <div key={`pad-${i}`} className="h-16 rounded-lg bg-slate-50/40" />
                ))}
                {monthDates.map((d) => {
                  const rec = byDate.get(d);
                  const meta = rec ? ATTENDANCE_STATUS_META[rec.status] : null;
                  const dayNum = d.slice(-2);
                  return (
                    <div
                      key={d}
                      className={`h-16 rounded-lg border p-1.5 flex flex-col justify-between text-xs ${
                        meta ? `${meta.bg} ${meta.border}` : "bg-white border-slate-100"
                      }`}
                    >
                      <span className="font-semibold text-slate-700">{Number(dayNum)}</span>
                      {meta ? (
                        <span className={`text-[10px] font-bold ${meta.color}`}>{meta.short}</span>
                      ) : (
                        <span className="text-[10px] text-slate-300">—</span>
                      )}
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>

          {/* Daily Table */}
          <Card className="overflow-hidden">
            <div tabIndex={0} role="region" aria-label="Daily attendance history" className="hs-table-wrapper">
              <table className="min-w-[680px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-600">
                  <tr>
                    <th className="border-b px-4 py-3">Date</th>
                    <th className="border-b px-4 py-3">Status</th>
                    <th className="border-b px-4 py-3">Check-In</th>
                    <th className="border-b px-4 py-3">Check-Out</th>
                    <th className="border-b px-4 py-3">Total Hours</th>
                    <th className="border-b px-4 py-3">Remarks</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {records.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                        No attendance entries recorded for this month yet.
                      </td>
                    </tr>
                  ) : (
                    records.map((r) => {
                      const meta = ATTENDANCE_STATUS_META[r.status];
                      return (
                        <tr key={r._id}>
                          <td className="px-4 py-2.5 font-medium">{formatDisplayDate(r.date)}</td>
                          <td className="px-4 py-2.5">
                            <span
                              className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium ${meta?.bg} ${meta?.color} ${meta?.border}`}
                            >
                              {meta?.label || r.status}
                            </span>
                          </td>
                          <td className="px-4 py-2.5 text-xs">
                            {r.checkIn || "—"}
                            {r.lateMinutes > 0 ? (
                              <Badge variant="warning" className="ml-2">
                                Late {r.lateMinutes}m
                              </Badge>
                            ) : null}
                          </td>
                          <td className="px-4 py-2.5 text-xs">{r.checkOut || "—"}</td>
                          <td className="px-4 py-2.5 text-xs font-medium">
                            {formatMinutesAsDuration(r.workingMinutes)}
                          </td>
                          <td className="px-4 py-2.5 text-xs text-slate-500">{r.remarks || "—"}</td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
