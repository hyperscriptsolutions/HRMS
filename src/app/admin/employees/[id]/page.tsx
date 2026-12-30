"use client";

import React, { useEffect, useState, useCallback } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  Save,
  Upload,
  Download,
  Trash2,
  FileText,
  Wallet,
  History,
  UserCheck,
  Loader2,
  Lock,
  Unlock,
  Eye,
  EyeOff,
  Camera,
  KeyRound,
  Copy,
} from "lucide-react";
import { toast } from "sonner";
import { DocumentPreviewModal, type PreviewDocState } from "@/components/documents/DocumentPreviewModal";
import { getInitials } from "@/lib/utils";
import { PageHeader, LoadingState, ErrorBanner } from "@/components/ui/feedback";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import { DEPARTMENTS, DOCUMENT_CATEGORIES, DOCUMENT_CATEGORY_LABELS } from "@/lib/constants";
import { formatCurrency, formatDisplayDate, formatFileSize } from "@/lib/format";

interface EmployeeDetail {
  _id: string;
  employeeCode: string;
  fullName: string;
  profilePhotoUrl?: string;
  fatherName: string;
  dateOfBirth: string;
  gender: string;
  mobile: string;
  email: string;
  currentAddress: string;
  permanentAddress: string;
  emergencyContactName: string;
  emergencyContactPhone: string;
  bloodGroup: string;
  designation: string;
  department: string;
  joiningDate: string;
  employmentType: string;
  status: string;
  workLocation: string;
  shiftStart: string;
  shiftEnd: string;
  monthlyFixedSalary: number;
  basicSalary: number;
  hra: number;
  otherAllowances: number;
  incentives: number;
  overtimeRate: number;
  pfApplicable: boolean;
  esiApplicable: boolean;
  salaryPaymentMethod: string;
  panNumber: string;
  bankAccountNumber: string;
  bankIfsc: string;
  leaveQuota?: {
    paid?: number | null;
    casual?: number | null;
    sick?: number | null;
    emergency?: number | null;
  };
  changeHistory: Array<{
    field: string;
    previousValue: unknown;
    newValue: unknown;
    changedByName: string;
    reason: string;
    changedAt: string;
  }>;
}

interface SalaryStruct {
  _id: string;
  effectiveFrom: string;
  monthlyFixedSalary: number;
  basicSalary: number;
  hra: number;
  otherAllowances: number;
  defaultIncentives: number;
  overtimeRatePerHour: number;
  pfApplicable: boolean;
  esiApplicable: boolean;
  notes: string;
  isActive: boolean;
}

interface DocRow {
  _id: string;
  name: string;
  category: string;
  originalFileName: string;
  mimeType: string;
  size: number;
  uploadedByName: string;
  status: string;
  allowEmployeeDownload: boolean;
  version: number;
  createdAt: string;
}

export default function EmployeeDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [employee, setEmployee] = useState<EmployeeDetail | null>(null);
  const [structures, setStructures] = useState<SalaryStruct[]>([]);
  const [documents, setDocuments] = useState<DocRow[]>([]);
  const [tab, setTab] = useState<"profile" | "documents" | "salary" | "history">("profile");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Edit profile state
  const [editForm, setEditForm] = useState<
    Partial<EmployeeDetail> & {
      reason?: string;
      newPassword?: string;
      leavePaid?: string;
      leaveCasual?: string;
      leaveSick?: string;
      leaveEmergency?: string;
    }
  >({});
  const [savingProfile, setSavingProfile] = useState(false);

  // Saved credentials viewer (Super Admin only)
  const [creds, setCreds] = useState<{
    employeeCode: string;
    username: string;
    email: string;
    savedPassword: string | null;
  } | null>(null);
  const [showCredPw, setShowCredPw] = useState(false);
  const [loadingCreds, setLoadingCreds] = useState(false);

  // Upload doc modal
  const [docOpen, setDocOpen] = useState(false);
  const [docFile, setDocFile] = useState<File | null>(null);
  const [docName, setDocName] = useState("");
  const [docCategory, setDocCategory] = useState("aadhaar_card");
  const [docAllowDownload, setDocAllowDownload] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [previewDoc, setPreviewDoc] = useState<PreviewDocState | null>(null);
  const [photoVersion, setPhotoVersion] = useState(0);

  // Revise salary modal
  const [salOpen, setSalOpen] = useState(false);
  const [salForm, setSalForm] = useState({
    effectiveFrom: new Date().toISOString().slice(0, 10),
    monthlyFixedSalary: "",
    basicSalary: "",
    hra: "",
    otherAllowances: "",
    defaultIncentives: "0",
    overtimeRatePerHour: "0",
    pfApplicable: false,
    esiApplicable: false,
    notes: "",
  });
  const [savingSalary, setSavingSalary] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [empRes, docRes] = await Promise.all([
        apiFetch<{ employee: EmployeeDetail; salaryStructures: SalaryStruct[] }>(`/api/employees/${id}`),
        apiFetch<DocRow[]>(`/api/documents?employeeId=${id}`),
      ]);
      setEmployee(empRes.data.employee);
      setStructures(empRes.data.salaryStructures);
      setDocuments(docRes.data);
      setEditForm({
        ...empRes.data.employee,
        leavePaid:
          empRes.data.employee.leaveQuota?.paid !== null &&
          empRes.data.employee.leaveQuota?.paid !== undefined
            ? String(empRes.data.employee.leaveQuota.paid)
            : "",
        leaveCasual:
          empRes.data.employee.leaveQuota?.casual !== null &&
          empRes.data.employee.leaveQuota?.casual !== undefined
            ? String(empRes.data.employee.leaveQuota.casual)
            : "",
        leaveSick:
          empRes.data.employee.leaveQuota?.sick !== null &&
          empRes.data.employee.leaveQuota?.sick !== undefined
            ? String(empRes.data.employee.leaveQuota.sick)
            : "",
        leaveEmergency:
          empRes.data.employee.leaveQuota?.emergency !== null &&
          empRes.data.employee.leaveQuota?.emergency !== undefined
            ? String(empRes.data.employee.leaveQuota.emergency)
            : "",
        newPassword: "",
        reason: "",
      });
      setSalForm({
        effectiveFrom: new Date().toISOString().slice(0, 10),
        monthlyFixedSalary: String(empRes.data.employee.monthlyFixedSalary),
        basicSalary: String(empRes.data.employee.basicSalary),
        hra: String(empRes.data.employee.hra),
        otherAllowances: String(empRes.data.employee.otherAllowances),
        defaultIncentives: String(empRes.data.employee.incentives || 0),
        overtimeRatePerHour: String(empRes.data.employee.overtimeRate || 0),
        pfApplicable: empRes.data.employee.pfApplicable,
        esiApplicable: empRes.data.employee.esiApplicable,
        notes: "",
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load employee.");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await apiFetch(`/api/employees/${id}`, {
        method: "PATCH",
        body: JSON.stringify({
          fullName: editForm.fullName,
          fatherName: editForm.fatherName,
          dateOfBirth: editForm.dateOfBirth,
          gender: editForm.gender,
          email: editForm.email,
          mobile: editForm.mobile,
          currentAddress: editForm.currentAddress,
          permanentAddress: editForm.permanentAddress,
          designation: editForm.designation,
          department: editForm.department,
          joiningDate: editForm.joiningDate,
          status: editForm.status,
          employmentType: editForm.employmentType,
          workLocation: editForm.workLocation,
          shiftStart: editForm.shiftStart,
          shiftEnd: editForm.shiftEnd,
          bloodGroup: editForm.bloodGroup,
          emergencyContactName: editForm.emergencyContactName,
          emergencyContactPhone: editForm.emergencyContactPhone,
          salaryPaymentMethod: editForm.salaryPaymentMethod,
          panNumber: editForm.panNumber,
          bankAccountNumber: editForm.bankAccountNumber,
          bankIfsc: editForm.bankIfsc,
          leaveQuota: {
            paid:
              editForm.leavePaid !== undefined && editForm.leavePaid !== ""
                ? Number(editForm.leavePaid)
                : null,
            casual:
              editForm.leaveCasual !== undefined && editForm.leaveCasual !== ""
                ? Number(editForm.leaveCasual)
                : null,
            sick:
              editForm.leaveSick !== undefined && editForm.leaveSick !== ""
                ? Number(editForm.leaveSick)
                : null,
            emergency:
              editForm.leaveEmergency !== undefined && editForm.leaveEmergency !== ""
                ? Number(editForm.leaveEmergency)
                : null,
          },
          ...(editForm.newPassword?.trim() ? { newPassword: editForm.newPassword.trim() } : {}),
          reason: editForm.reason || "Admin profile update",
        }),
      });
      toast.success("Employee profile updated");
      if (editForm.newPassword?.trim()) {
        setCreds(null);
        setShowCredPw(false);
      }
      loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Update failed");
    } finally {
      setSavingProfile(false);
    }
  };

  const handleRevealCreds = async () => {
    if (creds) {
      setShowCredPw((v) => !v);
      return;
    }
    setLoadingCreds(true);
    try {
      const res = await apiFetch<{
        employeeCode: string;
        username: string;
        email: string;
        savedPassword: string | null;
      }>(`/api/employees/${id}/credentials`);
      setCreds(res.data);
      setShowCredPw(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not load credentials");
    } finally {
      setLoadingCreds(false);
    }
  };

  const handleUploadDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!docFile) {
      toast.error("Please select a file.");
      return;
    }
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", docFile);
      fd.append("employeeId", id);
      fd.append("name", docName || docFile.name);
      fd.append("category", docCategory);
      fd.append("allowEmployeeDownload", String(docAllowDownload));
      await apiFetch("/api/documents", { method: "POST", body: fd });
      toast.success("Document uploaded securely");
      setDocOpen(false);
      setDocFile(null);
      setDocName("");
      loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  const handleDownloadDoc = async (docId: string) => {
    try {
      const res = await apiFetch<{ url: string }>(`/api/documents/${docId}/signed-url?mode=download`);
      window.open(res.data.url, "_blank", "noopener,noreferrer");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Download failed");
    }
  };

  const handleViewDoc = async (doc: DocRow) => {
    try {
      const res = await apiFetch<{ url: string; mimeType: string; originalFileName: string }>(
        `/api/documents/${doc._id}/signed-url?mode=view`
      );
      setPreviewDoc({
        id: doc._id,
        name: doc.name,
        originalFileName: res.data.originalFileName || doc.originalFileName,
        mimeType: res.data.mimeType || doc.mimeType,
        viewUrl: res.data.url,
        canDownload: true,
        onDownload: () => handleDownloadDoc(doc._id),
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Preview unavailable");
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      await apiFetch(`/api/employees/${id}/photo`, { method: "POST", body: fd });
      toast.success("Profile photo updated");
      setPhotoVersion((v) => v + 1);
      loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Photo upload failed");
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleToggleDownload = async (doc: DocRow) => {
    try {
      await apiFetch(`/api/documents/${doc._id}`, {
        method: "PATCH",
        body: JSON.stringify({ allowEmployeeDownload: !doc.allowEmployeeDownload }),
      });
      toast.success(
        !doc.allowEmployeeDownload
          ? "Employee download enabled"
          : "Employee download restricted"
      );
      loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not update permission");
    }
  };

  const handleDeleteDoc = async (docId: string) => {
    if (!confirm("Delete this document? This will revoke access for the employee.")) return;
    try {
      await apiFetch(`/api/documents/${docId}`, { method: "DELETE" });
      toast.success("Document removed");
      loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Delete failed");
    }
  };

  const handleSaveSalary = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSalary(true);
    try {
      await apiFetch(`/api/employees/${id}/salary-structures`, {
        method: "POST",
        body: JSON.stringify({
          ...salForm,
          monthlyFixedSalary: Number(salForm.monthlyFixedSalary) || 0,
          basicSalary: Number(salForm.basicSalary) || 0,
          hra: Number(salForm.hra) || 0,
          otherAllowances: Number(salForm.otherAllowances) || 0,
          defaultIncentives: Number(salForm.defaultIncentives) || 0,
          overtimeRatePerHour: Number(salForm.overtimeRatePerHour) || 0,
        }),
      });
      toast.success("New salary structure saved with effective date");
      setSalOpen(false);
      loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save salary structure");
    } finally {
      setSavingSalary(false);
    }
  };

  if (loading) return <LoadingState label="Loading employee profile..." />;
  if (error || !employee) return <ErrorBanner message={error || "Not found"} onRetry={loadAll} />;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <Button asChild variant="ghost" size="sm">
          <Link href="/admin/employees">
            <ArrowLeft className="h-4 w-4" /> Back to Employees
          </Link>
        </Button>
      </div>

      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <div className="relative group h-16 w-16 shrink-0">
            {employee.profilePhotoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={`/api/employees/${employee._id}/photo?v=${photoVersion}`}
                alt={employee.fullName}
                className="h-16 w-16 rounded-full object-cover border-2 border-slate-200 shadow-sm"
              />
            ) : (
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[#0B1E3D] text-lg font-bold text-white shadow-sm">
                {getInitials(employee.fullName)}
              </div>
            )}
            <label
              htmlFor="emp-detail-photo"
              title="Upload or change photo"
              className="absolute -bottom-1 -right-1 flex h-7 w-7 cursor-pointer items-center justify-center rounded-full bg-sky-600 text-white shadow hover:bg-sky-700"
            >
              {uploadingPhoto ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Camera className="h-3.5 w-3.5" />
              )}
              <input
                id="emp-detail-photo"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                onChange={handlePhotoUpload}
              />
            </label>
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[#0B1E3D]">
              {employee.fullName} ({employee.employeeCode})
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              {employee.designation} • {employee.department} • Joined {formatDisplayDate(employee.joiningDate)}
            </p>
          </div>
        </div>
        <Badge
          variant={
            employee.status === "active"
              ? "success"
              : employee.status === "resigned"
                ? "warning"
                : "default"
          }
        >
          {employee.status.toUpperCase()}
        </Badge>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1 border-b border-slate-200">
        {[
          { key: "profile", label: "Profile & Edit", icon: UserCheck },
          { key: "documents", label: `Documents (${documents.length})`, icon: FileText },
          { key: "salary", label: "Salary Structures", icon: Wallet },
          { key: "history", label: `Change History (${employee.changeHistory?.length || 0})`, icon: History },
        ].map((t) => {
          const Icon = t.icon;
          const active = tab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key as typeof tab)}
              className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium transition cursor-pointer ${
                active
                  ? "border-sky-600 text-sky-700"
                  : "border-transparent text-slate-500 hover:text-slate-800"
              }`}
            >
              <Icon className="h-4 w-4" /> {t.label}
            </button>
          );
        })}
      </div>

      {tab === "profile" ? (
        <Card>
          <CardHeader>
            <CardTitle>Employee Information</CardTitle>
            <CardDescription>Changes to designation, department, status, or salary are logged automatically.</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSaveProfile} className="space-y-6">
              <fieldset className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 rounded-xl border border-slate-200 p-4">
                <legend className="px-2 text-xs font-bold uppercase tracking-wider text-sky-700">
                  Personal Details
                </legend>
                <div className="space-y-1">
                  <Label htmlFor="ed-name">Full Name *</Label>
                  <Input
                    id="ed-name"
                    required
                    value={editForm.fullName || ""}
                    onChange={(e) => setEditForm({ ...editForm, fullName: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="ed-father">Father&apos;s Name</Label>
                  <Input
                    id="ed-father"
                    value={editForm.fatherName || ""}
                    onChange={(e) => setEditForm({ ...editForm, fatherName: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="ed-email">Email Address *</Label>
                  <Input
                    id="ed-email"
                    type="email"
                    required
                    value={editForm.email || ""}
                    onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="ed-mobile">Mobile *</Label>
                  <Input
                    id="ed-mobile"
                    required
                    value={editForm.mobile || ""}
                    onChange={(e) => setEditForm({ ...editForm, mobile: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="ed-dob">Date of Birth</Label>
                  <Input
                    id="ed-dob"
                    type="date"
                    value={editForm.dateOfBirth || ""}
                    onChange={(e) => setEditForm({ ...editForm, dateOfBirth: e.target.value })}
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <Label htmlFor="ed-gender">Gender</Label>
                    <SelectNative
                      id="ed-gender"
                      value={editForm.gender || "male"}
                      onChange={(e) => setEditForm({ ...editForm, gender: e.target.value })}
                    >
                      <option value="male">Male</option>
                      <option value="female">Female</option>
                      <option value="other">Other</option>
                    </SelectNative>
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="ed-blood">Blood Group</Label>
                    <Input
                      id="ed-blood"
                      value={editForm.bloodGroup || ""}
                      onChange={(e) => setEditForm({ ...editForm, bloodGroup: e.target.value })}
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="ed-ec-name">Emergency Contact Name</Label>
                  <Input
                    id="ed-ec-name"
                    value={editForm.emergencyContactName || ""}
                    onChange={(e) => setEditForm({ ...editForm, emergencyContactName: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="ed-ec">Emergency Contact Phone</Label>
                  <Input
                    id="ed-ec"
                    value={editForm.emergencyContactPhone || ""}
                    onChange={(e) => setEditForm({ ...editForm, emergencyContactPhone: e.target.value })}
                  />
                </div>
                <div className="space-y-1 sm:col-span-2 lg:col-span-3 grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label htmlFor="ed-addr">Current Address</Label>
                    <Textarea
                      id="ed-addr"
                      rows={2}
                      value={editForm.currentAddress || ""}
                      onChange={(e) => setEditForm({ ...editForm, currentAddress: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="ed-paddr">Permanent Address</Label>
                    <Textarea
                      id="ed-paddr"
                      rows={2}
                      value={editForm.permanentAddress || ""}
                      onChange={(e) => setEditForm({ ...editForm, permanentAddress: e.target.value })}
                    />
                  </div>
                </div>
              </fieldset>

              <fieldset className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 rounded-xl border border-slate-200 p-4">
                <legend className="px-2 text-xs font-bold uppercase tracking-wider text-sky-700">
                  Employment Details
                </legend>
                <div className="space-y-1">
                  <Label htmlFor="ed-desig">Designation *</Label>
                  <Input
                    id="ed-desig"
                    required
                    value={editForm.designation || ""}
                    onChange={(e) => setEditForm({ ...editForm, designation: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="ed-dept">Department *</Label>
                  <SelectNative
                    id="ed-dept"
                    value={editForm.department || ""}
                    onChange={(e) => setEditForm({ ...editForm, department: e.target.value })}
                  >
                    {DEPARTMENTS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </SelectNative>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="ed-joining">Joining Date *</Label>
                  <Input
                    id="ed-joining"
                    type="date"
                    required
                    value={editForm.joiningDate || ""}
                    onChange={(e) => setEditForm({ ...editForm, joiningDate: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="ed-etype">Employment Type</Label>
                  <SelectNative
                    id="ed-etype"
                    value={editForm.employmentType || "full_time"}
                    onChange={(e) => setEditForm({ ...editForm, employmentType: e.target.value })}
                  >
                    <option value="full_time">Full Time</option>
                    <option value="probation">Probation</option>
                    <option value="part_time">Part Time</option>
                    <option value="contract">Contract</option>
                    <option value="intern">Intern</option>
                  </SelectNative>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="ed-status">Status</Label>
                  <SelectNative
                    id="ed-status"
                    value={editForm.status || "active"}
                    onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}
                  >
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                    <option value="resigned">Resigned</option>
                  </SelectNative>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="ed-loc">Work Location</Label>
                  <Input
                    id="ed-loc"
                    value={editForm.workLocation || ""}
                    onChange={(e) => setEditForm({ ...editForm, workLocation: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="ed-sstart">Shift Start</Label>
                  <Input
                    id="ed-sstart"
                    type="time"
                    value={editForm.shiftStart || "09:30"}
                    onChange={(e) => setEditForm({ ...editForm, shiftStart: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="ed-send">Shift End</Label>
                  <Input
                    id="ed-send"
                    type="time"
                    value={editForm.shiftEnd || "18:30"}
                    onChange={(e) => setEditForm({ ...editForm, shiftEnd: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="ed-paymethod">Payment Method</Label>
                  <SelectNative
                    id="ed-paymethod"
                    value={editForm.salaryPaymentMethod || "bank_transfer"}
                    onChange={(e) => setEditForm({ ...editForm, salaryPaymentMethod: e.target.value })}
                  >
                    <option value="bank_transfer">Bank Transfer</option>
                    <option value="upi">UPI</option>
                    <option value="cash">Cash</option>
                    <option value="cheque">Cheque</option>
                  </SelectNative>
                </div>
              </fieldset>

              <fieldset className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 rounded-xl border border-slate-200 p-4">
                <legend className="px-2 text-xs font-bold uppercase tracking-wider text-sky-700">
                  Monthly Leave / Holiday Quota (Per Employee)
                </legend>
                <p className="sm:col-span-2 lg:col-span-4 text-xs text-slate-500">
                  Control exactly how many paid leaves/holidays this employee can take <strong>per month</strong>. Leave blank to use company default, or enter <strong>0</strong> for none.
                </p>
                <div className="space-y-1">
                  <Label htmlFor="ed-lp">Paid Leaves / Month</Label>
                  <Input
                    id="ed-lp"
                    type="number"
                    min="0"
                    max="31"
                    placeholder="Company default"
                    value={editForm.leavePaid ?? ""}
                    onChange={(e) => setEditForm({ ...editForm, leavePaid: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="ed-lc">Casual Leaves / Month</Label>
                  <Input
                    id="ed-lc"
                    type="number"
                    min="0"
                    max="31"
                    placeholder="Company default"
                    value={editForm.leaveCasual ?? ""}
                    onChange={(e) => setEditForm({ ...editForm, leaveCasual: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="ed-ls">Sick Leaves / Month</Label>
                  <Input
                    id="ed-ls"
                    type="number"
                    min="0"
                    max="31"
                    placeholder="Company default"
                    value={editForm.leaveSick ?? ""}
                    onChange={(e) => setEditForm({ ...editForm, leaveSick: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="ed-le">Emergency Leaves / Month</Label>
                  <Input
                    id="ed-le"
                    type="number"
                    min="0"
                    max="31"
                    placeholder="Company default"
                    value={editForm.leaveEmergency ?? ""}
                    onChange={(e) => setEditForm({ ...editForm, leaveEmergency: e.target.value })}
                  />
                </div>
              </fieldset>

              <fieldset className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 rounded-xl border border-slate-200 p-4">
                <legend className="px-2 text-xs font-bold uppercase tracking-wider text-sky-700">
                  Login Credentials, Banking & Audit
                </legend>
                <div className="sm:col-span-2 lg:col-span-3 rounded-lg border border-sky-200 bg-sky-50/60 p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="space-y-1">
                    <p className="font-semibold text-[#0B1E3D] flex items-center gap-1.5">
                      <KeyRound className="h-3.5 w-3.5 text-sky-600" /> Saved Employee Login (Encrypted)
                    </p>
                    <p className="text-slate-700">
                      ID: <strong className="font-mono">{employee.employeeCode}</strong> • Email:{" "}
                      <strong>{employee.email}</strong> • Password:{" "}
                      {creds ? (
                        creds.savedPassword ? (
                          <code className="rounded bg-white px-2 py-0.5 font-mono font-semibold border border-sky-200">
                            {showCredPw ? creds.savedPassword : "••••••••••"}
                          </code>
                        ) : (
                          <span className="text-amber-700">Not saved yet — set a password below</span>
                        )
                      ) : (
                        <span className="text-slate-500">••••••••••</span>
                      )}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={handleRevealCreds}
                      disabled={loadingCreds}
                    >
                      {loadingCreds ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : showCredPw && creds?.savedPassword ? (
                        <EyeOff className="h-3.5 w-3.5" />
                      ) : (
                        <Eye className="h-3.5 w-3.5" />
                      )}
                      {showCredPw && creds ? "Hide" : "Show Password"}
                    </Button>
                    {creds?.savedPassword ? (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          navigator.clipboard.writeText(
                            `ID: ${creds.employeeCode}\nEmail: ${creds.email}\nPassword: ${creds.savedPassword}`
                          );
                          toast.success("Credentials copied");
                        }}
                      >
                        <Copy className="h-3.5 w-3.5" /> Copy
                      </Button>
                    ) : null}
                  </div>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="ed-pan">PAN Number</Label>
                  <Input
                    id="ed-pan"
                    value={editForm.panNumber || ""}
                    onChange={(e) => setEditForm({ ...editForm, panNumber: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="ed-bank">Bank Account Number</Label>
                  <Input
                    id="ed-bank"
                    value={editForm.bankAccountNumber || ""}
                    onChange={(e) => setEditForm({ ...editForm, bankAccountNumber: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="ed-ifsc">Bank IFSC</Label>
                  <Input
                    id="ed-ifsc"
                    value={editForm.bankIfsc || ""}
                    onChange={(e) => setEditForm({ ...editForm, bankIfsc: e.target.value })}
                  />
                </div>
                <div className="space-y-1 sm:col-span-2">
                  <Label htmlFor="ed-reason">Audit Note / Reason</Label>
                  <Input
                    id="ed-reason"
                    placeholder="Optional reason for changes"
                    value={editForm.reason || ""}
                    onChange={(e) => setEditForm({ ...editForm, reason: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="ed-newpw">Reset Login Password (optional)</Label>
                  <Input
                    id="ed-newpw"
                    type="text"
                    minLength={8}
                    placeholder="Leave blank to keep current"
                    value={editForm.newPassword || ""}
                    onChange={(e) => setEditForm({ ...editForm, newPassword: e.target.value })}
                  />
                </div>
              </fieldset>

              <div className="flex justify-end">
                <Button type="submit" variant="primary" disabled={savingProfile}>
                  {savingProfile ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Save className="h-4 w-4" />
                  )}
                  Save Changes
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {tab === "documents" ? (
        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>Private Document Vault</CardTitle>
              <CardDescription>
                Stored privately outside public web root. Downloads use short-lived signed URLs.
              </CardDescription>
            </div>
            <Button variant="primary" size="sm" onClick={() => setDocOpen(true)}>
              <Upload className="h-4 w-4" /> Upload Document
            </Button>
          </CardHeader>
          <CardContent>
            {documents.length === 0 ? (
              <p className="py-10 text-center text-sm text-slate-500">
                No documents uploaded for this employee yet.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {documents.map((d) => (
                  <div key={d._id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div>
                      <p className="text-sm font-semibold text-slate-900">
                        {d.name}{" "}
                        <span className="text-xs font-normal text-slate-400">v{d.version}</span>
                      </p>
                      <p className="text-xs text-slate-500">
                        {DOCUMENT_CATEGORY_LABELS[d.category] || d.category} • {formatFileSize(d.size)}{" "}
                        • Uploaded {formatDisplayDate(d.createdAt)} by {d.uploadedByName}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleToggleDownload(d)}
                        title="Toggle employee download permission"
                      >
                        {d.allowEmployeeDownload ? (
                          <>
                            <Unlock className="h-3.5 w-3.5 text-emerald-600" /> Employee Access
                          </>
                        ) : (
                          <>
                            <Lock className="h-3.5 w-3.5 text-amber-600" /> Restricted
                          </>
                        )}
                      </Button>
                      <Button variant="primary" size="sm" onClick={() => handleViewDoc(d)}>
                        <Eye className="h-3.5 w-3.5" /> View
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => handleDownloadDoc(d._id)}>
                        <Download className="h-3.5 w-3.5" /> Download
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="text-rose-600 hover:bg-rose-50"
                        onClick={() => handleDeleteDoc(d._id)}
                        aria-label={`Delete ${d.name}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      ) : null}

      {tab === "salary" ? (
        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>Salary Structure History</CardTitle>
              <CardDescription>
                Current monthly fixed salary: <strong>{formatCurrency(employee.monthlyFixedSalary)}</strong>
              </CardDescription>
            </div>
            <Button variant="primary" size="sm" onClick={() => setSalOpen(true)}>
              Revise Salary
            </Button>
          </CardHeader>
          <CardContent>
            <div tabIndex={0} role="region" aria-label="Salary structure history" className="hs-table-wrapper">
              <table className="min-w-[680px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-600">
                  <tr>
                    <th className="border-b px-3 py-2.5">Effective From</th>
                    <th className="border-b px-3 py-2.5 text-right">Monthly Fixed</th>
                    <th className="border-b px-3 py-2.5 text-right">Basic</th>
                    <th className="border-b px-3 py-2.5 text-right">HRA</th>
                    <th className="border-b px-3 py-2.5 text-right">Other</th>
                    <th className="border-b px-3 py-2.5 text-right">OT/hr</th>
                    <th className="border-b px-3 py-2.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {structures.map((s) => (
                    <tr key={s._id}>
                      <td className="px-3 py-2.5 font-medium">{formatDisplayDate(s.effectiveFrom)}</td>
                      <td className="px-3 py-2.5 text-right font-semibold tabular-nums">
                        {formatCurrency(s.monthlyFixedSalary)}
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{formatCurrency(s.basicSalary)}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{formatCurrency(s.hra)}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums">
                        {formatCurrency(s.otherAllowances)}
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums">
                        {formatCurrency(s.overtimeRatePerHour)}
                      </td>
                      <td className="px-3 py-2.5">
                        <Badge variant={s.isActive ? "success" : "default"}>
                          {s.isActive ? "Current" : "Historical"}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {tab === "history" ? (
        <Card>
          <CardHeader>
            <CardTitle>Change History</CardTitle>
            <CardDescription>Audit log of important profile and salary revisions.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {!employee.changeHistory?.length ? (
              <p className="py-8 text-center text-sm text-slate-500">No changes recorded yet.</p>
            ) : (
              employee.changeHistory.map((h, i) => (
                <div key={i} className="rounded-lg border border-slate-100 bg-slate-50 px-4 py-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-[#0B1E3D] uppercase">{h.field}</span>
                    <span className="text-slate-500">
                      {h.changedByName} • {new Date(h.changedAt).toLocaleString("en-IN")}
                    </span>
                  </div>
                  <p className="mt-1 text-slate-700">
                    <span className="text-rose-700 line-through">{String(h.previousValue ?? "—")}</span>{" "}
                    → <span className="font-semibold text-emerald-700">{String(h.newValue ?? "—")}</span>
                  </p>
                  {h.reason ? <p className="mt-1 text-slate-500">Reason: {h.reason}</p> : null}
                </div>
              ))
            )}
          </CardContent>
        </Card>
      ) : null}

      {/* Upload Document Modal */}
      <Dialog open={docOpen} onOpenChange={setDocOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Upload Official Document</DialogTitle>
            <DialogDescription>
              Files are stored privately and only accessible via authenticated signed download URLs.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleUploadDoc} className="space-y-4">
            <div className="space-y-1">
              <Label htmlFor="doc-name">Document Name *</Label>
              <Input
                id="doc-name"
                required
                placeholder="e.g., Aadhaar Card - Front & Back"
                value={docName}
                onChange={(e) => setDocName(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="doc-cat">Category</Label>
              <SelectNative
                id="doc-cat"
                value={docCategory}
                onChange={(e) => setDocCategory(e.target.value)}
              >
                {DOCUMENT_CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </SelectNative>
            </div>
            <div className="space-y-1">
              <Label htmlFor="doc-file">File (PDF, JPG, PNG, DOC, XLSX — max 10MB) *</Label>
              <Input
                id="doc-file"
                type="file"
                required
                onChange={(e) => setDocFile(e.target.files?.[0] || null)}
              />
            </div>
            <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={docAllowDownload}
                onChange={(e) => setDocAllowDownload(e.target.checked)}
                className="h-4 w-4 accent-sky-600"
              />
              Allow employee to download this document
            </label>
            <DialogFooter>
              <Button variant="outline" onClick={() => setDocOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={uploading}>
                {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                Upload
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Revise Salary Modal */}
      <Dialog open={salOpen} onOpenChange={setSalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Revise Salary Structure</DialogTitle>
            <DialogDescription>
              Historical payroll records remain locked to their original structure.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveSalary} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="s-eff">Effective Date *</Label>
                <Input
                  id="s-eff"
                  type="date"
                  required
                  value={salForm.effectiveFrom}
                  onChange={(e) => setSalForm({ ...salForm, effectiveFrom: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="s-tot">Monthly Fixed (₹) *</Label>
                <Input
                  id="s-tot"
                  type="number"
                  required
                  value={salForm.monthlyFixedSalary}
                  onChange={(e) => {
                    setSalForm({
                      ...salForm,
                      monthlyFixedSalary: e.target.value,
                    });
                  }}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="s-basic">Basic (₹)</Label>
                <Input
                  id="s-basic"
                  type="number"
                  value={salForm.basicSalary}
                  onChange={(e) => setSalForm({ ...salForm, basicSalary: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="s-hra">HRA (₹)</Label>
                <Input
                  id="s-hra"
                  type="number"
                  value={salForm.hra}
                  onChange={(e) => setSalForm({ ...salForm, hra: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="s-other">Other Allowances (₹)</Label>
                <Input
                  id="s-other"
                  type="number"
                  value={salForm.otherAllowances}
                  onChange={(e) => setSalForm({ ...salForm, otherAllowances: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="s-ot">Overtime Rate (₹/hr)</Label>
                <Input
                  id="s-ot"
                  type="number"
                  value={salForm.overtimeRatePerHour}
                  onChange={(e) => setSalForm({ ...salForm, overtimeRatePerHour: e.target.value })}
                />
              </div>
            </div>
            <div className="flex items-center gap-6 pt-1">
              <label className="inline-flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={salForm.pfApplicable}
                  onChange={(e) => setSalForm({ ...salForm, pfApplicable: e.target.checked })}
                />
                PF Applicable
              </label>
              <label className="inline-flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={salForm.esiApplicable}
                  onChange={(e) => setSalForm({ ...salForm, esiApplicable: e.target.checked })}
                />
                ESI Applicable
              </label>
            </div>
            <div className="space-y-1">
              <Label htmlFor="s-notes">Notes / Revision Reason</Label>
              <Input
                id="s-notes"
                placeholder="e.g., Annual appraisal increment"
                value={salForm.notes}
                onChange={(e) => setSalForm({ ...salForm, notes: e.target.value })}
              />
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setSalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={savingSalary}>
                {savingSalary ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                Save Revision
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <DocumentPreviewModal doc={previewDoc} onClose={() => setPreviewDoc(null)} />
    </div>
  );
}
