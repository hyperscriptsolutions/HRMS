"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import {
  Plus,
  Search,
  Users,
  Eye,
  Pencil,
  Building2,
  Mail,
  Phone,
  Loader2,
  Copy,
  Check,
  Camera,
  ChevronDown,
  ChevronUp,
  X,
  KeyRound,
  EyeOff,
} from "lucide-react";
import { toast } from "sonner";
import { PageHeader, LoadingState, EmptyState, ErrorBanner } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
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
import { DEPARTMENTS, EMPLOYMENT_TYPE_LABELS } from "@/lib/constants";
import { formatCurrencyCompact, formatDisplayDate, todayISO } from "@/lib/format";
import { getInitials } from "@/lib/utils";

interface EmployeeRow {
  _id: string;
  employeeCode: string;
  fullName: string;
  email: string;
  mobile: string;
  department: string;
  designation: string;
  joiningDate: string;
  employmentType: string;
  status: "active" | "inactive" | "resigned";
  monthlyFixedSalary: number;
  workLocation: string;
  profilePhotoUrl?: string;
}

const INITIAL_FORM = {
  fullName: "",
  fatherName: "",
  dateOfBirth: "",
  gender: "male",
  mobile: "",
  email: "",
  currentAddress: "",
  permanentAddress: "",
  emergencyContactName: "",
  emergencyContactPhone: "",
  bloodGroup: "",
  designation: "",
  department: "Engineering",
  joiningDate: todayISO(),
  employmentType: "full_time",
  workLocation: "Head Office",
  shiftStart: "09:30",
  shiftEnd: "18:30",
  monthlyFixedSalary: "25000",
  basicSalary: "",
  hra: "",
  otherAllowances: "",
  incentives: "",
  overtimeRate: "",
  pfApplicable: false,
  esiApplicable: false,
  salaryPaymentMethod: "bank_transfer",
  bankAccountNumber: "",
  bankIfsc: "",
  panNumber: "",
  leavePaid: "",
  leaveCasual: "",
  leaveSick: "",
  leaveEmergency: "",
  initialPassword: "",
};

export default function AdminEmployeesPage() {
  const [employees, setEmployees] = useState<EmployeeRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [department, setDepartment] = useState("all");
  const [status, setStatus] = useState("all");

  const [addOpen, setAddOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(INITIAL_FORM);
  const [showOptionalSalary, setShowOptionalSalary] = useState(false);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string>("");
  const [credModal, setCredModal] = useState<{
    employeeCode: string;
    fullName: string;
    username: string;
    email: string;
    savedPassword: string | null;
  } | null>(null);
  const [credLoading, setCredLoading] = useState(false);
  const [showCredPw, setShowCredPw] = useState(false);
  const [createdCreds, setCreatedCreds] = useState<{
    employeeCode: string;
    fullName: string;
    email: string;
    temporaryPassword?: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  const loadEmployees = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set("search", search.trim());
      if (department !== "all") qs.set("department", department);
      if (status !== "all") qs.set("status", status);
      const res = await apiFetch<EmployeeRow[]>(`/api/employees?${qs.toString()}`);
      setEmployees(res.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load employees.");
    } finally {
      setLoading(false);
    }
  }, [search, department, status]);

  useEffect(() => {
    const t = setTimeout(loadEmployees, 200);
    return () => clearTimeout(t);
  }, [loadEmployees]);

  const handlePhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null;
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      toast.error("Only JPG, PNG, or WEBP photos are supported.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Photo must be 5 MB or smaller.");
      return;
    }
    if (photoPreview) URL.revokeObjectURL(photoPreview);
    setPhotoFile(file);
    setPhotoPreview(URL.createObjectURL(file));
  };

  const clearPhoto = () => {
    if (photoPreview) URL.revokeObjectURL(photoPreview);
    setPhotoFile(null);
    setPhotoPreview("");
  };

  const openCredentials = async (empId: string) => {
    setCredLoading(true);
    setShowCredPw(false);
    try {
      const res = await apiFetch<{
        employeeCode: string;
        fullName: string;
        username: string;
        email: string;
        savedPassword: string | null;
      }>(`/api/employees/${empId}/credentials`);
      setCredModal(res.data);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not load credentials.");
    } finally {
      setCredLoading(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const hasAnyQuota =
        form.leavePaid !== "" ||
        form.leaveCasual !== "" ||
        form.leaveSick !== "" ||
        form.leaveEmergency !== "";
      const payload = {
        ...form,
        monthlyFixedSalary: Number(form.monthlyFixedSalary) || 0,
        basicSalary: form.basicSalary ? Number(form.basicSalary) : 0,
        hra: form.hra ? Number(form.hra) : 0,
        otherAllowances: form.otherAllowances ? Number(form.otherAllowances) : 0,
        incentives: form.incentives ? Number(form.incentives) : 0,
        overtimeRate: form.overtimeRate ? Number(form.overtimeRate) : 0,
        leaveQuota: hasAnyQuota
          ? {
              paid: form.leavePaid !== "" ? Number(form.leavePaid) : null,
              casual: form.leaveCasual !== "" ? Number(form.leaveCasual) : null,
              sick: form.leaveSick !== "" ? Number(form.leaveSick) : null,
              emergency: form.leaveEmergency !== "" ? Number(form.leaveEmergency) : null,
            }
          : undefined,
        initialPassword: form.initialPassword.trim() || undefined,
      };
      const res = await apiFetch<{
        employee: EmployeeRow;
        credentials: { email: string; temporaryPassword?: string };
      }>("/api/employees", {
        method: "POST",
        body: JSON.stringify(payload),
      });

      if (photoFile) {
        const fd = new FormData();
        fd.append("file", photoFile);
        await apiFetch(`/api/employees/${res.data.employee._id}/photo`, {
          method: "POST",
          body: fd,
        }).catch(() => {
          toast.error("Employee created, but photo upload failed. You can upload it from their profile.");
        });
      }

      toast.success(`Added ${res.data.employee.fullName} (${res.data.employee.employeeCode})`);
      setAddOpen(false);
      setForm(INITIAL_FORM);
      setShowOptionalSalary(false);
      clearPhoto();
      setCreatedCreds({
        employeeCode: res.data.employee.employeeCode,
        fullName: res.data.employee.fullName,
        email: res.data.credentials.email,
        temporaryPassword: res.data.credentials.temporaryPassword,
      });
      loadEmployees();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not add employee.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Employees"
        description="Manage employee profiles, employment terms, salary structures, and login accounts."
        actions={
          <Button variant="primary" onClick={() => setAddOpen(true)}>
            <Plus className="h-4 w-4" /> Add Employee
          </Button>
        }
      />

      {/* Search & Filters */}
      <Card className="p-4">
        <search>
          <div className="grid gap-3 md:grid-cols-4">
            <div className="relative md:col-span-2">
              <Label htmlFor="emp-search" className="sr-only">
                Search employees
              </Label>
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                id="emp-search"
                type="search"
                placeholder="Search by name, Employee ID, email, or designation..."
                className="pl-9"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="emp-dept" className="sr-only">
                Department
              </Label>
              <SelectNative
                id="emp-dept"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
              >
                <option value="all">All Departments</option>
                {DEPARTMENTS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </SelectNative>
            </div>
            <div>
              <Label htmlFor="emp-status" className="sr-only">
                Status
              </Label>
              <SelectNative id="emp-status" value={status} onChange={(e) => setStatus(e.target.value)}>
                <option value="all">All Statuses</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
                <option value="resigned">Resigned</option>
              </SelectNative>
            </div>
          </div>
        </search>
      </Card>

      {/* Directory Table */}
      {loading ? (
        <LoadingState label="Loading employees..." />
      ) : error ? (
        <ErrorBanner message={error} onRetry={loadEmployees} />
      ) : employees.length === 0 ? (
        <EmptyState
          icon={<Users className="h-6 w-6" />}
          title="No employees found"
          description="Try adjusting your search filters or add your first employee to Hyperscript HRMS."
          action={
            <Button variant="primary" size="sm" onClick={() => setAddOpen(true)}>
              <Plus className="h-4 w-4" /> Add Employee
            </Button>
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <div tabIndex={0} role="region" aria-label="Employee directory" className="hs-table-wrapper">
            <table className="min-w-[820px] text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
                <tr>
                  <th className="border-b border-slate-200 px-4 py-3">Employee</th>
                  <th className="border-b border-slate-200 px-4 py-3">Role & Department</th>
                  <th className="border-b border-slate-200 px-4 py-3">Contact</th>
                  <th className="border-b border-slate-200 px-4 py-3">Joining</th>
                  <th className="border-b border-slate-200 px-4 py-3 text-right">Monthly Salary</th>
                  <th className="border-b border-slate-200 px-4 py-3">Status</th>
                  <th className="border-b border-slate-200 px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {employees.map((emp) => (
                  <tr key={emp._id} className="hover:bg-slate-50/80 transition-colors">
                    <th scope="row" className="px-4 py-3 font-normal bg-white">
                      <div className="flex items-center gap-3">
                        {emp.profilePhotoUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={`/api/employees/${emp._id}/photo`}
                            alt={emp.fullName}
                            className="h-9 w-9 shrink-0 rounded-full object-cover border border-slate-200"
                          />
                        ) : (
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#0B1E3D] text-xs font-bold text-white">
                            {getInitials(emp.fullName)}
                          </div>
                        )}
                        <div>
                          <Link
                            href={`/admin/employees/${emp._id}`}
                            className="font-semibold text-slate-900 hover:text-sky-700"
                          >
                            {emp.fullName}
                          </Link>
                          <p className="text-xs font-medium text-sky-700">{emp.employeeCode}</p>
                        </div>
                      </div>
                    </th>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-800">{emp.designation}</p>
                      <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-500">
                        <Building2 className="h-3 w-3" /> {emp.department} •{" "}
                        {EMPLOYMENT_TYPE_LABELS[emp.employmentType] || emp.employmentType}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      <p className="flex items-center gap-1.5">
                        <Mail className="h-3 w-3 text-slate-400" /> {emp.email}
                      </p>
                      <p className="mt-0.5 flex items-center gap-1.5">
                        <Phone className="h-3 w-3 text-slate-400" /> {emp.mobile}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">
                      {formatDisplayDate(emp.joiningDate)}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                      {formatCurrencyCompact(emp.monthlyFixedSalary)}
                    </td>
                    <td className="px-4 py-3">
                      <Badge
                        variant={
                          emp.status === "active"
                            ? "success"
                            : emp.status === "resigned"
                              ? "warning"
                              : "default"
                        }
                      >
                        {emp.status}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => openCredentials(emp._id)}
                          disabled={credLoading}
                          title="View saved login ID & password"
                        >
                          <KeyRound className="h-3.5 w-3.5 text-sky-700" /> Login
                        </Button>
                        <Button asChild variant="primary" size="sm">
                          <Link href={`/admin/employees/${emp._id}`}>
                            <Pencil className="h-3.5 w-3.5" /> Edit
                          </Link>
                        </Button>
                        <Button asChild variant="outline" size="sm">
                          <Link href={`/admin/employees/${emp._id}`}>
                            <Eye className="h-3.5 w-3.5" /> View
                          </Link>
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

      {/* Add Employee Dialog */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>Add New Employee</DialogTitle>
            <DialogDescription>
              Employee ID is automatically generated. An individual employee login account will be
              provisioned immediately.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreate} className="space-y-6">
            <fieldset className="space-y-3 rounded-xl border border-slate-200 p-4">
              <legend className="px-2 text-xs font-bold uppercase tracking-wider text-sky-700">
                1. Personal Information
              </legend>
              {/* Profile Photo Upload */}
              <div className="flex flex-wrap items-center gap-4 pb-2 border-b border-slate-100">
                <div className="relative h-16 w-16 shrink-0 rounded-full border-2 border-dashed border-slate-300 bg-slate-50 flex items-center justify-center overflow-hidden">
                  {photoPreview ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={photoPreview} alt="Preview" className="h-full w-full object-cover" />
                  ) : (
                    <Camera className="h-6 w-6 text-slate-400" />
                  )}
                </div>
                <div className="space-y-1">
                  <Label htmlFor="f-photo">Profile Photo (optional)</Label>
                  <div className="flex flex-wrap items-center gap-2">
                    <label
                      htmlFor="f-photo"
                      className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Camera className="h-3.5 w-3.5" /> {photoFile ? "Change Photo" : "Upload Photo"}
                    </label>
                    <input
                      id="f-photo"
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="sr-only"
                      onChange={handlePhotoSelect}
                    />
                    {photoFile ? (
                      <button
                        type="button"
                        onClick={clearPhoto}
                        className="inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs text-rose-600 hover:bg-rose-50 cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" /> Remove
                      </button>
                    ) : null}
                  </div>
                  <p className="text-[11px] text-slate-500">JPG, PNG, or WEBP • Max 5 MB</p>
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="f-fullName">Full Name *</Label>
                  <Input
                    id="f-fullName"
                    required
                    value={form.fullName}
                    onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="f-fatherName">Father&apos;s Name</Label>
                  <Input
                    id="f-fatherName"
                    value={form.fatherName}
                    onChange={(e) => setForm({ ...form, fatherName: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="f-email">Email Address *</Label>
                  <Input
                    id="f-email"
                    type="email"
                    required
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="f-mobile">Mobile Number *</Label>
                  <Input
                    id="f-mobile"
                    required
                    value={form.mobile}
                    onChange={(e) => setForm({ ...form, mobile: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="f-dob">Date of Birth</Label>
                  <Input
                    id="f-dob"
                    type="date"
                    value={form.dateOfBirth}
                    onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })}
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <Label htmlFor="f-gender">Gender</Label>
                    <SelectNative
                      id="f-gender"
                      value={form.gender}
                      onChange={(e) => setForm({ ...form, gender: e.target.value })}
                    >
                      <option value="male">Male</option>
                      <option value="female">Female</option>
                      <option value="other">Other</option>
                    </SelectNative>
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="f-blood">Blood Group</Label>
                    <Input
                      id="f-blood"
                      placeholder="O+, A+, etc."
                      value={form.bloodGroup}
                      onChange={(e) => setForm({ ...form, bloodGroup: e.target.value })}
                    />
                  </div>
                </div>
                <div className="space-y-1 sm:col-span-2">
                  <Label htmlFor="f-addr">Current Address</Label>
                  <Textarea
                    id="f-addr"
                    rows={2}
                    value={form.currentAddress}
                    onChange={(e) => setForm({ ...form, currentAddress: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="f-ec-name">Emergency Contact Name</Label>
                  <Input
                    id="f-ec-name"
                    value={form.emergencyContactName}
                    onChange={(e) => setForm({ ...form, emergencyContactName: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="f-ec-phone">Emergency Contact Phone</Label>
                  <Input
                    id="f-ec-phone"
                    value={form.emergencyContactPhone}
                    onChange={(e) => setForm({ ...form, emergencyContactPhone: e.target.value })}
                  />
                </div>
              </div>
            </fieldset>

            <fieldset className="space-y-3 rounded-xl border border-slate-200 p-4">
              <legend className="px-2 text-xs font-bold uppercase tracking-wider text-sky-700">
                2. Employment Details
              </legend>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="f-designation">Designation *</Label>
                  <Input
                    id="f-designation"
                    required
                    value={form.designation}
                    onChange={(e) => setForm({ ...form, designation: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="f-department">Department *</Label>
                  <SelectNative
                    id="f-department"
                    value={form.department}
                    onChange={(e) => setForm({ ...form, department: e.target.value })}
                  >
                    {DEPARTMENTS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </SelectNative>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="f-joining">Joining Date *</Label>
                  <Input
                    id="f-joining"
                    type="date"
                    required
                    value={form.joiningDate}
                    onChange={(e) => setForm({ ...form, joiningDate: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="f-type">Employment Type</Label>
                  <SelectNative
                    id="f-type"
                    value={form.employmentType}
                    onChange={(e) => setForm({ ...form, employmentType: e.target.value })}
                  >
                    <option value="full_time">Full Time</option>
                    <option value="probation">Probation</option>
                    <option value="part_time">Part Time</option>
                    <option value="contract">Contract</option>
                    <option value="intern">Intern</option>
                  </SelectNative>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="f-location">Work Location</Label>
                  <Input
                    id="f-location"
                    value={form.workLocation}
                    onChange={(e) => setForm({ ...form, workLocation: e.target.value })}
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <Label htmlFor="f-sstart">Shift Start</Label>
                    <Input
                      id="f-sstart"
                      type="time"
                      value={form.shiftStart}
                      onChange={(e) => setForm({ ...form, shiftStart: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="f-send">Shift End</Label>
                    <Input
                      id="f-send"
                      type="time"
                      value={form.shiftEnd}
                      onChange={(e) => setForm({ ...form, shiftEnd: e.target.value })}
                    />
                  </div>
                </div>
              </div>
            </fieldset>

            <fieldset className="space-y-3 rounded-xl border border-slate-200 p-4">
              <legend className="px-2 text-xs font-bold uppercase tracking-wider text-sky-700">
                3. Salary & Account Login
              </legend>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="f-monthly">Monthly Fixed Salary (₹) *</Label>
                  <Input
                    id="f-monthly"
                    type="number"
                    min="0"
                    required
                    value={form.monthlyFixedSalary}
                    onChange={(e) => setForm({ ...form, monthlyFixedSalary: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="f-paymethod">Payment Method</Label>
                  <SelectNative
                    id="f-paymethod"
                    value={form.salaryPaymentMethod}
                    onChange={(e) => setForm({ ...form, salaryPaymentMethod: e.target.value })}
                  >
                    <option value="bank_transfer">Bank Transfer</option>
                    <option value="upi">UPI</option>
                    <option value="cash">Cash</option>
                    <option value="cheque">Cheque</option>
                  </SelectNative>
                </div>

                {/* Collapsible optional salary breakdown & PF/ESI dropdown */}
                <div className="sm:col-span-2 rounded-lg border border-slate-200 bg-slate-50/70">
                  <button
                    type="button"
                    aria-expanded={showOptionalSalary}
                    onClick={() => setShowOptionalSalary((v) => !v)}
                    className="flex w-full items-center justify-between px-3.5 py-2.5 text-left text-xs font-semibold text-slate-700 hover:text-[#0B1E3D] cursor-pointer"
                  >
                    <span>Optional: Breakdown, Allowances, Overtime & PF / ESI</span>
                    {showOptionalSalary ? (
                      <ChevronUp className="h-4 w-4 text-slate-500" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-slate-500" />
                    )}
                  </button>

                  {showOptionalSalary ? (
                    <div className="grid gap-3 sm:grid-cols-2 border-t border-slate-200 bg-white p-3.5 rounded-b-lg">
                      <p className="sm:col-span-2 text-[11px] text-slate-500">
                        Leave blank to keep only the Monthly Fixed Salary without dividing it into separate categories.
                      </p>
                      <div className="space-y-1">
                        <Label htmlFor="f-basic">Basic Salary (₹, optional)</Label>
                        <Input
                          id="f-basic"
                          type="number"
                          min="0"
                          placeholder="Auto if blank"
                          value={form.basicSalary}
                          onChange={(e) => setForm({ ...form, basicSalary: e.target.value })}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="f-hra">HRA (₹, optional)</Label>
                        <Input
                          id="f-hra"
                          type="number"
                          min="0"
                          placeholder="Auto if blank"
                          value={form.hra}
                          onChange={(e) => setForm({ ...form, hra: e.target.value })}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="f-other">Other Allowances (₹, optional)</Label>
                        <Input
                          id="f-other"
                          type="number"
                          min="0"
                          placeholder="Auto if blank"
                          value={form.otherAllowances}
                          onChange={(e) => setForm({ ...form, otherAllowances: e.target.value })}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="f-inc">Default Incentives (₹, optional)</Label>
                        <Input
                          id="f-inc"
                          type="number"
                          min="0"
                          placeholder="0"
                          value={form.incentives}
                          onChange={(e) => setForm({ ...form, incentives: e.target.value })}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="f-ot">Overtime Rate (₹/hr, optional)</Label>
                        <Input
                          id="f-ot"
                          type="number"
                          min="0"
                          placeholder="0"
                          value={form.overtimeRate}
                          onChange={(e) => setForm({ ...form, overtimeRate: e.target.value })}
                        />
                      </div>
                      <div className="flex items-center gap-6 pt-5">
                        <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={form.pfApplicable}
                            onChange={(e) => setForm({ ...form, pfApplicable: e.target.checked })}
                            className="h-4 w-4 rounded border-slate-300 accent-sky-600"
                          />
                          PF Applicable
                        </label>
                        <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={form.esiApplicable}
                            onChange={(e) => setForm({ ...form, esiApplicable: e.target.checked })}
                            className="h-4 w-4 rounded border-slate-300 accent-sky-600"
                          />
                          ESI Applicable
                        </label>
                      </div>
                    </div>
                  ) : null}
                </div>

                <div className="space-y-1 sm:col-span-2">
                  <p className="text-xs font-semibold text-slate-700">
                    Monthly Leave / Holiday Allowance (optional — leave blank for company default, or enter 0)
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <div className="space-y-1">
                      <Label htmlFor="f-lp">Paid / mo</Label>
                      <Input
                        id="f-lp"
                        type="number"
                        min="0"
                        max="31"
                        placeholder="Default"
                        value={form.leavePaid}
                        onChange={(e) => setForm({ ...form, leavePaid: e.target.value })}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="f-lc">Casual / mo</Label>
                      <Input
                        id="f-lc"
                        type="number"
                        min="0"
                        max="31"
                        placeholder="Default"
                        value={form.leaveCasual}
                        onChange={(e) => setForm({ ...form, leaveCasual: e.target.value })}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="f-ls">Sick / mo</Label>
                      <Input
                        id="f-ls"
                        type="number"
                        min="0"
                        max="31"
                        placeholder="Default"
                        value={form.leaveSick}
                        onChange={(e) => setForm({ ...form, leaveSick: e.target.value })}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="f-le">Emergency / mo</Label>
                      <Input
                        id="f-le"
                        type="number"
                        min="0"
                        max="31"
                        placeholder="Default"
                        value={form.leaveEmergency}
                        onChange={(e) => setForm({ ...form, leaveEmergency: e.target.value })}
                      />
                    </div>
                  </div>
                </div>

                <div className="space-y-1 sm:col-span-2">
                  <Label htmlFor="f-pw">Initial Password (optional — auto-generated if blank)</Label>
                  <Input
                    id="f-pw"
                    type="text"
                    minLength={8}
                    placeholder="Leave blank to generate secure temporary password"
                    value={form.initialPassword}
                    onChange={(e) => setForm({ ...form, initialPassword: e.target.value })}
                  />
                </div>
              </div>
            </fieldset>

            <DialogFooter>
              <Button variant="outline" onClick={() => setAddOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={saving}>
                {saving ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" /> Creating...
                  </>
                ) : (
                  "Create Employee"
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Provisioned Credentials Modal */}
      <Dialog open={!!createdCreds} onOpenChange={() => setCreatedCreds(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Employee Account Created</DialogTitle>
            <DialogDescription>
              Share these login credentials securely with {createdCreds?.fullName}.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-sm">
            <p>
              <span className="text-slate-600">Employee ID:</span>{" "}
              <strong className="text-[#0B1E3D]">{createdCreds?.employeeCode}</strong>
            </p>
            <p>
              <span className="text-slate-600">Login Email:</span>{" "}
              <strong className="text-slate-900">{createdCreds?.email}</strong>
            </p>
            {createdCreds?.temporaryPassword ? (
              <p>
                <span className="text-slate-600">Temporary Password:</span>{" "}
                <code className="rounded bg-white px-2 py-0.5 font-mono text-xs font-bold text-rose-700 border border-emerald-200">
                  {createdCreds.temporaryPassword}
                </code>
              </p>
            ) : null}
          </div>
          <DialogFooter>
            {createdCreds?.temporaryPassword ? (
              <Button
                variant="outline"
                onClick={() => {
                  navigator.clipboard.writeText(
                    `Email: ${createdCreds.email}\nPassword: ${createdCreds.temporaryPassword}`
                  );
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2000);
                }}
              >
                {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
                {copied ? "Copied" : "Copy Credentials"}
              </Button>
            ) : null}
            <Button variant="primary" onClick={() => setCreatedCreds(null)}>
              Done
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Saved Credentials Modal (Admin only, encrypted at rest) */}
      <Dialog open={!!credModal} onOpenChange={() => setCredModal(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Employee Login Credentials</DialogTitle>
            <DialogDescription>
              Saved securely (AES-256-GCM encrypted) for {credModal?.fullName}. Only Super Admin can view this.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm">
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500">Employee ID</span>
              <strong className="font-mono text-[#0B1E3D]">{credModal?.employeeCode}</strong>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500">Login Email</span>
              <strong className="text-slate-900">{credModal?.email}</strong>
            </div>
            <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200">
              <span className="text-slate-500">Saved Password</span>
              {credModal?.savedPassword ? (
                <div className="flex items-center gap-2">
                  <code className="rounded bg-white px-2 py-0.5 font-mono text-xs font-semibold text-slate-900 border border-slate-200">
                    {showCredPw ? credModal.savedPassword : "••••••••••"}
                  </code>
                  <button
                    type="button"
                    onClick={() => setShowCredPw((v) => !v)}
                    aria-label={showCredPw ? "Hide password" : "Show password"}
                    className="rounded p-1 text-slate-500 hover:bg-slate-200 cursor-pointer"
                  >
                    {showCredPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              ) : (
                <span className="text-xs text-amber-700">
                  Not saved yet — reset password in Edit Employee
                </span>
              )}
            </div>
          </div>
          <DialogFooter>
            {credModal?.savedPassword ? (
              <Button
                variant="outline"
                onClick={() => {
                  navigator.clipboard.writeText(
                    `ID: ${credModal.employeeCode}\nEmail: ${credModal.email}\nPassword: ${credModal.savedPassword}`
                  );
                  toast.success("Credentials copied to clipboard");
                }}
              >
                <Copy className="h-4 w-4" /> Copy Credentials
              </Button>
            ) : null}
            <Button variant="primary" onClick={() => setCredModal(null)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
