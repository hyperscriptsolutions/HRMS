"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import {
  CalendarCheck,
  CalendarOff,
  FileText,
  Wallet,
  Download,
  Megaphone,
  Clock,
  ArrowRight,
} from "lucide-react";
import { PageHeader, StatCard, LoadingState, ErrorBanner } from "@/components/ui/feedback";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api-client";
import { ATTENDANCE_STATUS_META } from "@/lib/constants";
import { formatCurrency, formatDisplayDate, formatMonthLabel } from "@/lib/format";

interface EmployeeDashData {
  today: string;
  month: string;
  employee: {
    fullName: string;
    employeeCode: string;
    designation: string;
    department: string;
    shiftStart: string;
    shiftEnd: string;
    joiningDate: string;
  } | null;
  todayAttendance: {
    status: string;
    checkIn?: string;
    checkOut?: string;
    lateMinutes: number;
  } | null;
  monthlySummary: {
    present: number;
    absent: number;
    halfDay: number;
    shortLeave: number;
    approvedLeave: number;
    lateArrivals: number;
    totalWorkingHours: number;
    attendancePercentage: number;
  };
  leaveBalance: {
    paid: { total: number; remaining: number };
    casual: { total: number; remaining: number };
    sick: { total: number; remaining: number };
    emergency: { total: number; remaining: number };
  };
  pendingLeaves: Array<{ _id: string; leaveType: string; startDate: string; endDate: string; numberOfDays: number }>;
  pendingShortLeaves: Array<{ _id: string; date: string; fromTime: string; toTime: string }>;
  currentMonthSalaryStatus: { status: string; paymentStatus: string; netSalary: number | null };
  latestSlip: { _id: string; month: string; slipNumber: string; snapshot: { netSalary: number } } | null;
  documentsCount: number;
  announcements: Array<{ _id: string; title: string; body: string; priority: string; publishedAt: string }>;
}

export default function EmployeeDashboardPage() {
  const [data, setData] = useState<EmployeeDashData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await apiFetch<EmployeeDashData>("/api/dashboard/employee");
      setData(res.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load dashboard.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) return <LoadingState label="Loading your portal..." />;
  if (error || !data) return <ErrorBanner message={error || "No data"} onRetry={load} />;
  if (!data.employee) {
    return (
      <Card className="p-8 text-center">
        <p className="text-sm text-slate-600">
          No employee profile is linked to this login account. Please contact HR.
        </p>
      </Card>
    );
  }

  const todayMeta = data.todayAttendance ? ATTENDANCE_STATUS_META[data.todayAttendance.status] : null;
  const totalBalance =
    (data.leaveBalance.paid?.remaining ?? 0) +
    data.leaveBalance.casual.remaining +
    data.leaveBalance.sick.remaining +
    data.leaveBalance.emergency.remaining;

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Welcome, ${data.employee.fullName.split(" ")[0]}`}
        description={`${data.employee.employeeCode} • ${data.employee.designation} • ${data.employee.department} • Shift ${data.employee.shiftStart}–${data.employee.shiftEnd}`}
        actions={
          <Button asChild variant="primary" size="sm">
            <Link href="/employee/leaves">
              <CalendarOff className="h-4 w-4" /> Apply Leave
            </Link>
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Today's Attendance"
          value={todayMeta ? todayMeta.label : "Not Marked"}
          sublabel={
            data.todayAttendance?.checkIn
              ? `In: ${data.todayAttendance.checkIn}${data.todayAttendance.checkOut ? ` • Out: ${data.todayAttendance.checkOut}` : ""}`
              : formatDisplayDate(data.today)
          }
          icon={<CalendarCheck className="h-5 w-5" />}
          accent={data.todayAttendance?.status === "present" ? "emerald" : "navy"}
        />
        <StatCard
          label="Monthly Attendance"
          value={`${data.monthlySummary.attendancePercentage}%`}
          sublabel={`${data.monthlySummary.present} present • ${data.monthlySummary.totalWorkingHours}h logged`}
          icon={<Clock className="h-5 w-5" />}
          accent="cyan"
        />
        <StatCard
          label="Monthly Leave Balance"
          value={`${totalBalance} days`}
          sublabel={`PL ${data.leaveBalance.paid?.remaining ?? 0} • CL ${data.leaveBalance.casual.remaining} • SL ${data.leaveBalance.sick.remaining} • EL ${data.leaveBalance.emergency.remaining}`}
          icon={<CalendarOff className="h-5 w-5" />}
          accent="indigo"
        />
        <StatCard
          label="Salary Status"
          value={
            data.currentMonthSalaryStatus.netSalary !== null
              ? formatCurrency(data.currentMonthSalaryStatus.netSalary)
              : data.currentMonthSalaryStatus.status === "not_generated"
                ? "Pending"
                : data.currentMonthSalaryStatus.status.toUpperCase()
          }
          sublabel={`${formatMonthLabel(data.month)} • ${data.currentMonthSalaryStatus.paymentStatus}`}
          icon={<Wallet className="h-5 w-5" />}
          accent="emerald"
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Latest Salary Slip */}
        <Card className="border-t-4 border-t-[#0B1E3D]">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Wallet className="h-4 w-4 text-sky-600" /> Latest Salary Slip
            </CardTitle>
            <CardDescription>Only finalized slips are visible here.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {data.latestSlip ? (
              <>
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-4">
                  <p className="text-xs text-slate-500">{formatMonthLabel(data.latestSlip.month)}</p>
                  <p className="mt-1 text-2xl font-bold text-[#0B1E3D]">
                    {formatCurrency(data.latestSlip.snapshot.netSalary)}
                  </p>
                  <p className="mt-1 font-mono text-[11px] text-slate-500">
                    {data.latestSlip.slipNumber}
                  </p>
                </div>
                <div className="flex gap-2">
                  <a
                    href={`/api/salary-slips/${data.latestSlip._id}/pdf`}
                    className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#0B1E3D] text-xs font-medium text-white hover:bg-[#112A54]"
                  >
                    <Download className="h-3.5 w-3.5" /> Download PDF
                  </a>
                  <Button asChild variant="outline" size="sm">
                    <Link href="/employee/salary">All Slips</Link>
                  </Button>
                </div>
              </>
            ) : (
              <p className="py-6 text-center text-xs text-slate-500">
                No finalized salary slip available yet.
              </p>
            )}
          </CardContent>
        </Card>

        {/* Pending Requests + Documents */}
        <Card>
          <CardHeader>
            <CardTitle>Pending Requests & Vault</CardTitle>
            <CardDescription>Track approvals and access official documents</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold text-slate-800">Pending Full-Day Leaves</p>
                <p className="text-[11px] text-slate-500">
                  {data.pendingLeaves.length} awaiting HR review
                </p>
              </div>
              <Badge variant={data.pendingLeaves.length ? "warning" : "success"}>
                {data.pendingLeaves.length}
              </Badge>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold text-slate-800">Pending Short Leaves</p>
                <p className="text-[11px] text-slate-500">
                  {data.pendingShortLeaves.length} awaiting HR review
                </p>
              </div>
              <Badge variant={data.pendingShortLeaves.length ? "warning" : "success"}>
                {data.pendingShortLeaves.length}
              </Badge>
            </div>
            <Link
              href="/employee/documents"
              className="rounded-lg border border-sky-200 bg-sky-50/70 p-3 flex items-center justify-between hover:bg-sky-100/60 transition"
            >
              <div className="flex items-center gap-2.5">
                <FileText className="h-4 w-4 text-sky-700" />
                <div>
                  <p className="text-xs font-semibold text-slate-900">Official Documents</p>
                  <p className="text-[11px] text-slate-600">
                    {data.documentsCount} document(s) in your vault
                  </p>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-sky-700" />
            </Link>
          </CardContent>
        </Card>

        {/* Announcements */}
        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Megaphone className="h-4 w-4 text-[#0B1E3D]" /> Announcements
              </CardTitle>
              <CardDescription>Recent company updates</CardDescription>
            </div>
            <Link href="/employee/announcements" className="text-xs font-medium text-sky-600 hover:underline">
              View all
            </Link>
          </CardHeader>
          <CardContent className="space-y-3">
            {data.announcements.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500">No announcements right now.</p>
            ) : (
              data.announcements.slice(0, 3).map((a) => (
                <div key={a._id} className="rounded-lg border border-slate-100 bg-slate-50 p-3">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-semibold text-slate-900">{a.title}</p>
                    <Badge variant={a.priority === "urgent" ? "danger" : "cyan"}>{a.priority}</Badge>
                  </div>
                  <p className="mt-1 text-xs text-slate-600 line-clamp-2">{a.body}</p>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
