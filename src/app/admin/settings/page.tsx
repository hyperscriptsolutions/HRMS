"use client";

import React, { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Save, Plus, Trash2, ShieldCheck, Loader2, UserCircle } from "lucide-react";
import { toast } from "sonner";
import { PageHeader, LoadingState, ErrorBanner } from "@/components/ui/feedback";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, Label, SelectNative } from "@/components/ui/form-controls";
import { apiFetch } from "@/lib/api-client";

interface Holiday {
  date: string;
  name: string;
  type: "public" | "company" | "optional";
}

interface CompanySettingsData {
  companyName: string;
  legalName: string;
  address: string;
  email: string;
  phone: string;
  website: string;
  gstOrCin: string;
  employeeIdPrefix: string;
  shiftStart: string;
  shiftEnd: string;
  standardWorkHoursPerDay: number;
  lateGraceMinutes: number;
  earlyDepartureGraceMinutes: number;
  halfDayThresholdMinutes: number;
  holidays: Holiday[];
  shortLeavePolicy: {
    monthlyLimit: number;
    maxHoursPerLeave: number;
    deductAfterLimit: boolean;
    deductionMode: "hourly" | "half_day_per_excess" | "fixed_per_excess";
    fixedDeductionAmount: number;
  };
  leavePolicy: {
    monthlyPaidLeaves: number;
    monthlyCasualLeaves: number;
    monthlySickLeaves: number;
    monthlyEmergencyLeaves: number;
    annualCasualLeaves: number;
    annualSickLeaves: number;
    annualEmergencyLeaves: number;
    paidLeaveTypes: string[];
  };
  payrollPolicy: {
    salaryDivisorMode: "calendar_days" | "fixed_30" | "working_days";
    halfDayDeductionFactor: number;
    deductUnapprovedAbsents: boolean;
    treatUnmarkedAsAbsent: boolean;
    pfDefaultRate: number;
    esiDefaultRate: number;
    overtimeMultiplier: number;
  };
}

interface AuditLogItem {
  _id: string;
  actorEmail: string;
  actorRole: string;
  action: string;
  summary: string;
  reason?: string;
  createdAt: string;
}

export default function AdminSettingsPage() {
  const router = useRouter();
  const [settings, setSettings] = useState<CompanySettingsData | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [adminName, setAdminName] = useState("");
  const [adminEmail, setAdminEmail] = useState("");
  const [savingAdminName, setSavingAdminName] = useState(false);
  const [tab, setTab] = useState<"company" | "policies" | "holidays" | "audit">("policies");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [newHoliday, setNewHoliday] = useState<Holiday>({
    date: "",
    name: "",
    type: "public",
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [sRes, aRes, meRes] = await Promise.all([
        apiFetch<CompanySettingsData>("/api/settings"),
        apiFetch<AuditLogItem[]>("/api/audit-logs?limit=40"),
        apiFetch<{ user: { fullName: string; email: string } }>("/api/auth/me"),
      ]);
      setSettings(sRes.data);
      setAuditLogs(aRes.data);
      setAdminName(meRes.data.user.fullName);
      setAdminEmail(meRes.data.user.email);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load settings.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleSave = async () => {
    if (!settings) return;
    setSaving(true);
    try {
      await apiFetch("/api/settings", {
        method: "PATCH",
        body: JSON.stringify(settings),
      });
      toast.success("Company settings and payroll policies saved.");
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save settings.");
    } finally {
      setSaving(false);
    }
  };

  const handleSaveAdminName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (adminName.trim().length < 2) {
      toast.error("Name must be at least 2 characters.");
      return;
    }
    setSavingAdminName(true);
    try {
      await apiFetch("/api/auth/profile", {
        method: "PATCH",
        body: JSON.stringify({ fullName: adminName.trim() }),
      });
      toast.success("Admin name updated.");
      router.refresh();
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not update name.");
    } finally {
      setSavingAdminName(false);
    }
  };

  if (loading) return <LoadingState />;
  if (error || !settings) return <ErrorBanner message={error || "No settings"} onRetry={load} />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings & Policies"
        description="Configure your admin name, salary calculation rules, short-leave limits, shift timings, holidays, and audit logs."
        actions={
          <Button variant="primary" onClick={handleSave} disabled={saving}>
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Save Configuration
          </Button>
        }
      />

      {/* Admin Display Name Card (always accessible on Settings) */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <UserCircle className="h-5 w-5 text-sky-600" /> My Admin Account
          </CardTitle>
          <CardDescription>
            Update the display name shown in the sidebar, approvals, and audit logs ({adminEmail}).
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSaveAdminName} className="flex flex-wrap items-end gap-3">
            <div className="space-y-1 flex-1 min-w-[220px] max-w-sm">
              <Label htmlFor="admin-display-name">Admin Display Name</Label>
              <Input
                id="admin-display-name"
                required
                minLength={2}
                maxLength={120}
                value={adminName}
                onChange={(e) => setAdminName(e.target.value)}
              />
            </div>
            <Button type="submit" variant="default" disabled={savingAdminName}>
              {savingAdminName ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              Update Name
            </Button>
          </form>
        </CardContent>
      </Card>

      <div className="flex flex-wrap gap-1 border-b border-slate-200">
        {[
          { key: "policies", label: "Payroll & Leave Policies" },
          { key: "company", label: "Company & Shifts" },
          { key: "holidays", label: `Holidays (${settings.holidays.length})` },
          { key: "audit", label: "Security Audit Log" },
        ].map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key as typeof tab)}
            className={`border-b-2 px-4 py-2.5 text-sm font-medium transition cursor-pointer ${
              tab === t.key
                ? "border-sky-600 text-sky-700"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "policies" ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Payroll Calculation Rules</CardTitle>
              <CardDescription>Controls daily salary divisor, half-day & statutory deductions.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1">
                <Label htmlFor="set-div">Salary Divisor Mode</Label>
                <SelectNative
                  id="set-div"
                  value={settings.payrollPolicy.salaryDivisorMode}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      payrollPolicy: {
                        ...settings.payrollPolicy,
                        salaryDivisorMode: e.target.value as CompanySettingsData["payrollPolicy"]["salaryDivisorMode"],
                      },
                    })
                  }
                >
                  <option value="working_days">Scheduled Working Days (e.g. 26 days)</option>
                  <option value="fixed_30">Fixed 30 Days</option>
                  <option value="calendar_days">Actual Calendar Days (28/30/31)</option>
                </SelectNative>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="set-hd">Half-Day Deduction Factor</Label>
                  <Input
                    id="set-hd"
                    type="number"
                    step="0.1"
                    min="0"
                    max="1"
                    value={settings.payrollPolicy.halfDayDeductionFactor}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        payrollPolicy: {
                          ...settings.payrollPolicy,
                          halfDayDeductionFactor: Number(e.target.value),
                        },
                      })
                    }
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="set-otm">Overtime Multiplier</Label>
                  <Input
                    id="set-otm"
                    type="number"
                    step="0.1"
                    min="1"
                    value={settings.payrollPolicy.overtimeMultiplier}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        payrollPolicy: {
                          ...settings.payrollPolicy,
                          overtimeMultiplier: Number(e.target.value),
                        },
                      })
                    }
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="set-pf">Default PF Rate (%)</Label>
                  <Input
                    id="set-pf"
                    type="number"
                    step="0.5"
                    value={settings.payrollPolicy.pfDefaultRate}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        payrollPolicy: {
                          ...settings.payrollPolicy,
                          pfDefaultRate: Number(e.target.value),
                        },
                      })
                    }
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="set-esi">Default ESI Rate (%)</Label>
                  <Input
                    id="set-esi"
                    type="number"
                    step="0.05"
                    value={settings.payrollPolicy.esiDefaultRate}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        payrollPolicy: {
                          ...settings.payrollPolicy,
                          esiDefaultRate: Number(e.target.value),
                        },
                      })
                    }
                  />
                </div>
              </div>
              <div className="space-y-2 pt-2">
                <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.payrollPolicy.deductUnapprovedAbsents}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        payrollPolicy: {
                          ...settings.payrollPolicy,
                          deductUnapprovedAbsents: e.target.checked,
                        },
                      })
                    }
                    className="h-4 w-4 accent-sky-600"
                  />
                  Deduct salary for unapproved absent days
                </label>
                <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.payrollPolicy.treatUnmarkedAsAbsent}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        payrollPolicy: {
                          ...settings.payrollPolicy,
                          treatUnmarkedAsAbsent: e.target.checked,
                        },
                      })
                    }
                    className="h-4 w-4 accent-sky-600"
                  />
                  Treat unmarked working days as absent during payroll
                </label>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Short Leave & Annual Leave Policy</CardTitle>
              <CardDescription>Configurable monthly free allowance and excess deduction formula.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="sl-lim">Free Short Leaves / Month</Label>
                  <Input
                    id="sl-lim"
                    type="number"
                    min="0"
                    value={settings.shortLeavePolicy.monthlyLimit}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        shortLeavePolicy: {
                          ...settings.shortLeavePolicy,
                          monthlyLimit: Number(e.target.value),
                        },
                      })
                    }
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="sl-hrs">Max Hours Per Short Leave</Label>
                  <Input
                    id="sl-hrs"
                    type="number"
                    step="0.5"
                    min="0.5"
                    value={settings.shortLeavePolicy.maxHoursPerLeave}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        shortLeavePolicy: {
                          ...settings.shortLeavePolicy,
                          maxHoursPerLeave: Number(e.target.value),
                        },
                      })
                    }
                  />
                </div>
              </div>
              <div className="space-y-1">
                <Label htmlFor="sl-mode">Excess Short Leave Deduction Mode</Label>
                <SelectNative
                  id="sl-mode"
                  value={settings.shortLeavePolicy.deductionMode}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      shortLeavePolicy: {
                        ...settings.shortLeavePolicy,
                        deductionMode: e.target.value as CompanySettingsData["shortLeavePolicy"]["deductionMode"],
                      },
                    })
                  }
                >
                  <option value="hourly">Hourly Salary × Excess Hours</option>
                  <option value="half_day_per_excess">Half Day Deduction Per Excess Leave</option>
                  <option value="fixed_per_excess">Fixed Amount Per Excess Leave</option>
                </SelectNative>
              </div>
              {settings.shortLeavePolicy.deductionMode === "fixed_per_excess" ? (
                <div className="space-y-1">
                  <Label htmlFor="sl-fixed">Fixed Deduction Amount (₹)</Label>
                  <Input
                    id="sl-fixed"
                    type="number"
                    min="0"
                    value={settings.shortLeavePolicy.fixedDeductionAmount}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        shortLeavePolicy: {
                          ...settings.shortLeavePolicy,
                          fixedDeductionAmount: Number(e.target.value),
                        },
                      })
                    }
                  />
                </div>
              ) : null}
              <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.shortLeavePolicy.deductAfterLimit}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      shortLeavePolicy: {
                        ...settings.shortLeavePolicy,
                        deductAfterLimit: e.target.checked,
                      },
                    })
                  }
                  className="h-4 w-4 accent-sky-600"
                />
                Apply salary deduction for excess short leaves
              </label>

              <div className="border-t border-slate-100 pt-4">
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Monthly Paid Leave Quotas (Default per employee)
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="space-y-1">
                    <Label htmlFor="lv-paid">Paid / mo</Label>
                    <Input
                      id="lv-paid"
                      type="number"
                      min="0"
                      max="31"
                      value={settings.leavePolicy.monthlyPaidLeaves ?? 1}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          leavePolicy: {
                            ...settings.leavePolicy,
                            monthlyPaidLeaves: Number(e.target.value),
                          },
                        })
                      }
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="lv-cas">Casual / mo</Label>
                    <Input
                      id="lv-cas"
                      type="number"
                      min="0"
                      max="31"
                      value={settings.leavePolicy.monthlyCasualLeaves ?? 1}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          leavePolicy: {
                            ...settings.leavePolicy,
                            monthlyCasualLeaves: Number(e.target.value),
                          },
                        })
                      }
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="lv-sick">Sick / mo</Label>
                    <Input
                      id="lv-sick"
                      type="number"
                      min="0"
                      max="31"
                      value={settings.leavePolicy.monthlySickLeaves ?? 1}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          leavePolicy: {
                            ...settings.leavePolicy,
                            monthlySickLeaves: Number(e.target.value),
                          },
                        })
                      }
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="lv-emg">Emergency / mo</Label>
                    <Input
                      id="lv-emg"
                      type="number"
                      min="0"
                      max="31"
                      value={settings.leavePolicy.monthlyEmergencyLeaves ?? 0}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          leavePolicy: {
                            ...settings.leavePolicy,
                            monthlyEmergencyLeaves: Number(e.target.value),
                          },
                        })
                      }
                    />
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      ) : null}

      {tab === "company" ? (
        <Card>
          <CardHeader>
            <CardTitle>Company Branding & Shift Timings</CardTitle>
            <CardDescription>Displayed on official PDF salary slips and reports.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-1">
              <Label htmlFor="c-legal">Legal Company Name</Label>
              <Input
                id="c-legal"
                value={settings.legalName}
                onChange={(e) => setSettings({ ...settings, legalName: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="c-email">HR Email</Label>
              <Input
                id="c-email"
                value={settings.email}
                onChange={(e) => setSettings({ ...settings, email: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="c-phone">Phone</Label>
              <Input
                id="c-phone"
                value={settings.phone}
                onChange={(e) => setSettings({ ...settings, phone: e.target.value })}
              />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label htmlFor="c-addr">Registered Office Address</Label>
              <Input
                id="c-addr"
                value={settings.address}
                onChange={(e) => setSettings({ ...settings, address: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="c-cin">CIN / GST</Label>
              <Input
                id="c-cin"
                value={settings.gstOrCin}
                onChange={(e) => setSettings({ ...settings, gstOrCin: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="c-prefix">Employee ID Prefix</Label>
              <Input
                id="c-prefix"
                value={settings.employeeIdPrefix}
                onChange={(e) => setSettings({ ...settings, employeeIdPrefix: e.target.value.toUpperCase() })}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="c-sstart">Default Shift Start</Label>
              <Input
                id="c-sstart"
                type="time"
                value={settings.shiftStart}
                onChange={(e) => setSettings({ ...settings, shiftStart: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="c-send">Default Shift End</Label>
              <Input
                id="c-send"
                type="time"
                value={settings.shiftEnd}
                onChange={(e) => setSettings({ ...settings, shiftEnd: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="c-grace">Late Grace (minutes)</Label>
              <Input
                id="c-grace"
                type="number"
                min="0"
                value={settings.lateGraceMinutes}
                onChange={(e) =>
                  setSettings({ ...settings, lateGraceMinutes: Number(e.target.value) })
                }
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="c-wh">Standard Work Hours/Day</Label>
              <Input
                id="c-wh"
                type="number"
                min="1"
                max="16"
                value={settings.standardWorkHoursPerDay}
                onChange={(e) =>
                  setSettings({ ...settings, standardWorkHoursPerDay: Number(e.target.value) })
                }
              />
            </div>
          </CardContent>
        </Card>
      ) : null}

      {tab === "holidays" ? (
        <Card>
          <CardHeader>
            <CardTitle>Company Holiday Calendar</CardTitle>
            <CardDescription>Holidays are never counted as absent days in payroll calculations.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap items-end gap-2">
              <div className="space-y-1">
                <Label htmlFor="h-date">Date</Label>
                <Input
                  id="h-date"
                  type="date"
                  value={newHoliday.date}
                  onChange={(e) => setNewHoliday({ ...newHoliday, date: e.target.value })}
                />
              </div>
              <div className="space-y-1 flex-1 min-w-[180px]">
                <Label htmlFor="h-name">Holiday Name</Label>
                <Input
                  id="h-name"
                  placeholder="e.g., Republic Day"
                  value={newHoliday.name}
                  onChange={(e) => setNewHoliday({ ...newHoliday, name: e.target.value })}
                />
              </div>
              <Button
                variant="outline"
                onClick={() => {
                  if (!newHoliday.date || !newHoliday.name.trim()) return;
                  setSettings({
                    ...settings,
                    holidays: [...settings.holidays, newHoliday].sort((a, b) =>
                      a.date.localeCompare(b.date)
                    ),
                  });
                  setNewHoliday({ date: "", name: "", type: "public" });
                }}
              >
                <Plus className="h-4 w-4" /> Add Holiday
              </Button>
            </div>
            <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
              {settings.holidays.length === 0 ? (
                <p className="p-6 text-center text-sm text-slate-500">No holidays configured.</p>
              ) : (
                settings.holidays.map((h, i) => (
                  <div key={`${h.date}-${i}`} className="flex items-center justify-between px-4 py-2.5 text-sm">
                    <div>
                      <span className="font-mono text-xs text-sky-700 mr-3">{h.date}</span>
                      <span className="font-medium text-slate-900">{h.name}</span>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="text-rose-600"
                      onClick={() =>
                        setSettings({
                          ...settings,
                          holidays: settings.holidays.filter((_, idx) => idx !== i),
                        })
                      }
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                ))
              )}
            </div>
          </CardContent>
        </Card>
      ) : null}

      {tab === "audit" ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-emerald-600" /> Security & Operations Audit Log
            </CardTitle>
            <CardDescription>Immutable trail of logins, salary changes, payroll locks, document downloads, and approvals.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {auditLogs.map((log) => (
              <div key={log._id} className="rounded-lg border border-slate-100 bg-slate-50 px-3.5 py-2.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Badge variant="navy">{log.action}</Badge>
                    <span className="font-medium text-slate-900">{log.summary}</span>
                  </div>
                  <span className="text-slate-400">
                    {log.actorEmail} • {new Date(log.createdAt).toLocaleString("en-IN")}
                  </span>
                </div>
                {log.reason ? <p className="mt-1 text-slate-500">Reason: {log.reason}</p> : null}
              </div>
            ))}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
