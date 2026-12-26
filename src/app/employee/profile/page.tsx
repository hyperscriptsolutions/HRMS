"use client";

import React, { useEffect, useState } from "react";
import { ShieldCheck } from "lucide-react";
import { PageHeader, LoadingState, ErrorBanner } from "@/components/ui/feedback";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { apiFetch } from "@/lib/api-client";
import { EMPLOYMENT_TYPE_LABELS, PAYMENT_METHOD_LABELS } from "@/lib/constants";
import { formatCurrency, formatDisplayDate } from "@/lib/format";
import { getInitials } from "@/lib/utils";

interface EmpProfile {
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
  workLocation: string;
  shiftStart: string;
  shiftEnd: string;
  weeklyOffDays: string[];
  status: string;
  monthlyFixedSalary: number;
  basicSalary: number;
  hra: number;
  otherAllowances: number;
  salaryPaymentMethod: string;
  panNumber: string;
}

export default function EmployeeProfilePage() {
  const [employee, setEmployee] = useState<EmpProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      try {
        const res = await apiFetch<{ employee: EmpProfile }>("/api/dashboard/employee");
        setEmployee(res.data.employee);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load profile.");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  if (loading) return <LoadingState />;
  if (error || !employee) return <ErrorBanner message={error || "Profile unavailable."} />;

  const Row = ({ label, value }: { label: string; value?: string | number | null }) => (
    <div className="py-2.5 border-b border-slate-100 last:border-0 flex flex-col sm:flex-row sm:justify-between gap-1 text-sm">
      <span className="text-slate-500">{label}</span>
      <span className="font-medium text-slate-900 sm:text-right">{value || "—"}</span>
    </div>
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Profile"
        description="Official employee record maintained by Hyperscript Solutions HR."
        actions={
          <Badge variant="navy">
            <ShieldCheck className="h-3.5 w-3.5" /> Read-Only Record
          </Badge>
        }
      />

      <Card className="p-5 flex items-center gap-4">
        {employee.profilePhotoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={employee.profilePhotoUrl}
            alt={employee.fullName}
            className="h-16 w-16 rounded-full object-cover border-2 border-slate-200 shadow-sm shrink-0"
          />
        ) : (
          <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-[#0B1E3D] text-lg font-bold text-white shadow-sm">
            {getInitials(employee.fullName)}
          </div>
        )}
        <div>
          <h2 className="text-lg font-bold text-[#0B1E3D]">{employee.fullName}</h2>
          <p className="text-sm text-slate-600">
            {employee.designation} • {employee.department}
          </p>
          <p className="text-xs font-medium text-sky-700">{employee.employeeCode}</p>
        </div>
      </Card>

      <div className="rounded-xl border border-sky-200 bg-sky-50/70 px-4 py-3 text-xs text-slate-700">
        Need to update your address, phone number, or bank details? Please contact HR — official
        employee information can only be modified by Super Admin.
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Personal Information</CardTitle>
            <CardDescription>{employee.employeeCode}</CardDescription>
          </CardHeader>
          <CardContent>
            <Row label="Full Name" value={employee.fullName} />
            <Row label="Father's Name" value={employee.fatherName} />
            <Row label="Date of Birth" value={formatDisplayDate(employee.dateOfBirth)} />
            <Row label="Gender" value={employee.gender} />
            <Row label="Blood Group" value={employee.bloodGroup} />
            <Row label="Mobile" value={employee.mobile} />
            <Row label="Email" value={employee.email} />
            <Row label="Current Address" value={employee.currentAddress} />
            <Row label="Emergency Contact" value={`${employee.emergencyContactName || ""} ${employee.emergencyContactPhone || ""}`.trim()} />
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Employment Details</CardTitle>
            </CardHeader>
            <CardContent>
              <Row label="Designation" value={employee.designation} />
              <Row label="Department" value={employee.department} />
              <Row label="Employment Type" value={EMPLOYMENT_TYPE_LABELS[employee.employmentType] || employee.employmentType} />
              <Row label="Joining Date" value={formatDisplayDate(employee.joiningDate)} />
              <Row label="Work Location" value={employee.workLocation} />
              <Row label="Shift Timing" value={`${employee.shiftStart} – ${employee.shiftEnd}`} />
              <Row label="Weekly Off" value={(employee.weeklyOffDays || []).join(", ")} />
              <Row label="Status" value={employee.status.toUpperCase()} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Current Salary Structure</CardTitle>
            </CardHeader>
            <CardContent>
              <Row label="Monthly Fixed Salary" value={formatCurrency(employee.monthlyFixedSalary)} />
              {employee.basicSalary > 0 ? (
                <Row label="Basic Salary" value={formatCurrency(employee.basicSalary)} />
              ) : null}
              {employee.hra > 0 ? (
                <Row label="HRA" value={formatCurrency(employee.hra)} />
              ) : null}
              {employee.otherAllowances > 0 ? (
                <Row label="Other Allowances" value={formatCurrency(employee.otherAllowances)} />
              ) : null}
              <Row label="Payment Method" value={PAYMENT_METHOD_LABELS[employee.salaryPaymentMethod] || employee.salaryPaymentMethod} />
              <Row label="PAN Number" value={employee.panNumber} />
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
