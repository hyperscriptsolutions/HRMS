"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import {
  Users,
  UserCheck,
  UserX,
  CalendarOff,
  Clock,
  Wallet,
  Cake,
  Sparkles,
  Megaphone,
  ArrowRight,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
  AreaChart,
  Area,
} from "recharts";
import { PageHeader, StatCard, LoadingState, ErrorBanner } from "@/components/ui/feedback";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api-client";
import { formatCurrencyCompact, formatDisplayDate, formatMonthLabel } from "@/lib/format";

interface AdminDashboardData {
  today: string;
  month: string;
  kpis: {
    totalEmployees: number;
    activeCount: number;
    presentToday: number;
    absentToday: number;
    onLeaveToday: number;
    pendingLeaves: number;
    pendingShortLeaves: number;
    currentMonthPayroll: number;
    isPayrollGenerated: boolean;
    finalizedPayrollCount: number;
    totalMonthlySalaryExpense: number;
  };
  attendanceTrend: Array<{ date: string; present: number; absent: number; leave: number }>;
  departmentBreakdown: Array<{ department: string; count: number }>;
  payrollTrend: Array<{ month: string; total: number; count: number }>;
  upcomingBirthdays: Array<{
    _id: string;
    fullName: string;
    employeeCode: string;
    department: string;
    date: string;
    daysAway: number;
  }>;
  newEmployees: Array<{
    _id: string;
    fullName: string;
    employeeCode: string;
    department: string;
    designation: string;
    joiningDate: string;
  }>;
  recentAnnouncements: Array<{
    _id: string;
    title: string;
    category: string;
    priority: string;
    publishedAt: string;
  }>;
}

export default function AdminDashboardPage() {
  const [data, setData] = useState<AdminDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await apiFetch<AdminDashboardData>("/api/dashboard/admin");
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

  if (loading) return <LoadingState label="Loading HR overview..." />;
  if (error || !data) return <ErrorBanner message={error || "No data"} onRetry={load} />;

  const { kpis } = data;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Executive Dashboard"
        description={`Hyperscript Solutions overview for ${formatDisplayDate(data.today)} • ${formatMonthLabel(data.month)}`}
        actions={
          <>
            <Button asChild variant="outline" size="sm">
              <Link href="/admin/attendance">Mark Attendance</Link>
            </Button>
            <Button asChild variant="primary" size="sm">
              <Link href="/admin/payroll">Run Payroll</Link>
            </Button>
          </>
        }
      />

      {/* Primary KPI Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Total Employees"
          value={kpis.totalEmployees}
          sublabel={`${kpis.activeCount} currently active`}
          icon={<Users className="h-5 w-5" />}
          accent="navy"
        />
        <StatCard
          label="Present Today"
          value={kpis.presentToday}
          sublabel={`${kpis.absentToday} absent • ${kpis.onLeaveToday} on leave`}
          icon={<UserCheck className="h-5 w-5" />}
          accent="emerald"
        />
        <StatCard
          label="Pending Requests"
          value={kpis.pendingLeaves + kpis.pendingShortLeaves}
          sublabel={`${kpis.pendingLeaves} full-day • ${kpis.pendingShortLeaves} short leave`}
          icon={<Clock className="h-5 w-5" />}
          accent="amber"
        />
        <StatCard
          label="Monthly Payroll"
          value={formatCurrencyCompact(kpis.currentMonthPayroll)}
          sublabel={
            kpis.isPayrollGenerated
              ? `${kpis.finalizedPayrollCount} finalized this month`
              : "Estimated fixed salary expense"
          }
          icon={<Wallet className="h-5 w-5" />}
          accent="cyan"
        />
      </div>

      {/* Secondary quick status strip */}
      <div className="grid gap-4 sm:grid-cols-3">
        <Link
          href="/admin/leaves"
          className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3.5 transition hover:border-sky-300"
        >
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
              <CalendarOff className="h-4 w-4" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">Pending Leave Requests</p>
              <p className="text-lg font-bold text-slate-900">{kpis.pendingLeaves}</p>
            </div>
          </div>
          <ArrowRight className="h-4 w-4 text-slate-400" />
        </Link>

        <Link
          href="/admin/short-leaves"
          className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3.5 transition hover:border-sky-300"
        >
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-sky-50 text-sky-600">
              <Clock className="h-4 w-4" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">Pending Short Leaves</p>
              <p className="text-lg font-bold text-slate-900">{kpis.pendingShortLeaves}</p>
            </div>
          </div>
          <ArrowRight className="h-4 w-4 text-slate-400" />
        </Link>

        <Link
          href="/admin/attendance"
          className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3.5 transition hover:border-sky-300"
        >
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-rose-50 text-rose-600">
              <UserX className="h-4 w-4" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">Absent Today</p>
              <p className="text-lg font-bold text-slate-900">{kpis.absentToday}</p>
            </div>
          </div>
          <ArrowRight className="h-4 w-4 text-slate-400" />
        </Link>
      </div>

      {/* Charts */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Attendance Overview</CardTitle>
            <CardDescription>Daily present, absent, and approved leave trend this month</CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            {data.attendanceTrend.length === 0 ? (
              <div className="flex h-full items-center justify-center text-sm text-slate-400">
                No attendance marked yet for this month.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.attendanceTrend} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: "#64748B" }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#64748B" }} />
                  <Tooltip
                    contentStyle={{
                      borderRadius: 10,
                      border: "1px solid #E2E8F0",
                      fontSize: 12,
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="present" name="Present" fill="#0EA5E9" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="leave" name="On Leave" fill="#6366F1" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="absent" name="Absent" fill="#F43F5E" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Salary Expense Trend</CardTitle>
            <CardDescription>Total monthly net payroll across cycles</CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            {data.payrollTrend.length === 0 ? (
              <div className="flex h-full items-center justify-center text-sm text-slate-400">
                Generate payroll to view trend.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.payrollTrend} margin={{ top: 10, right: 8, left: -8, bottom: 0 }}>
                  <defs>
                    <linearGradient id="payGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#0B1E3D" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#0EA5E9" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="month" tick={{ fontSize: 11, fill: "#64748B" }} />
                  <YAxis
                    tick={{ fontSize: 10, fill: "#64748B" }}
                    tickFormatter={(v) => `₹${Math.round(v / 1000)}k`}
                  />
                  <Tooltip
                    formatter={(val) => formatCurrencyCompact(Number(val))}
                    contentStyle={{ borderRadius: 10, border: "1px solid #E2E8F0", fontSize: 12 }}
                  />
                  <Area
                    type="monotone"
                    dataKey="total"
                    name="Net Payroll"
                    stroke="#0B1E3D"
                    strokeWidth={2}
                    fill="url(#payGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Bottom 3 Panels */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Cake className="h-4 w-4 text-sky-600" /> Upcoming Birthdays
              </CardTitle>
              <CardDescription>Next 30 days</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {data.upcomingBirthdays.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">No upcoming birthdays this month.</p>
            ) : (
              data.upcomingBirthdays.map((b) => (
                <div
                  key={b._id}
                  className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2.5"
                >
                  <div>
                    <p className="text-sm font-medium text-slate-900">{b.fullName}</p>
                    <p className="text-xs text-slate-500">{b.department}</p>
                  </div>
                  <Badge variant="cyan">
                    {b.daysAway === 0 ? "Today!" : `${b.date} (${b.daysAway}d)`}
                  </Badge>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-emerald-600" /> New Employees
            </CardTitle>
            <CardDescription>Joined this month</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {data.newEmployees.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">No new joiners this month yet.</p>
            ) : (
              data.newEmployees.map((e) => (
                <Link
                  key={e._id}
                  href={`/admin/employees/${e._id}`}
                  className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2.5 transition hover:border-sky-200"
                >
                  <div>
                    <p className="text-sm font-medium text-slate-900">{e.fullName}</p>
                    <p className="text-xs text-slate-500">
                      {e.designation} • {e.employeeCode}
                    </p>
                  </div>
                  <Badge variant="success">{formatDisplayDate(e.joiningDate)}</Badge>
                </Link>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Megaphone className="h-4 w-4 text-[#0B1E3D]" /> Announcements
              </CardTitle>
              <CardDescription>Latest company notices</CardDescription>
            </div>
            <Link href="/admin/announcements" className="text-xs font-medium text-sky-600 hover:underline">
              Manage
            </Link>
          </CardHeader>
          <CardContent className="space-y-3">
            {data.recentAnnouncements.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">No announcements published.</p>
            ) : (
              data.recentAnnouncements.map((a) => (
                <div key={a._id} className="rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-medium text-slate-900 line-clamp-1">{a.title}</p>
                    <Badge
                      variant={
                        a.priority === "urgent" ? "danger" : a.priority === "important" ? "warning" : "default"
                      }
                    >
                      {a.priority}
                    </Badge>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500">
                    {formatDisplayDate(a.publishedAt)} • {a.category}
                  </p>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
