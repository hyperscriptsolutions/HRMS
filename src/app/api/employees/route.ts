import crypto from "crypto";
import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { Employee } from "@/models/Employee";
import { User } from "@/models/User";
import { SalaryStructure } from "@/models/SalaryStructure";
import { hashPassword, requireAdmin } from "@/lib/auth";
import { encryptSecret } from "@/lib/crypto";
import { createEmployeeSchema } from "@/lib/validators";
import { generateNextEmployeeCode, getCompanySettings } from "@/lib/settings";
import { recordAudit } from "@/lib/audit";
import { AppError, fail, ok } from "@/lib/errors";
import { roundMoney } from "@/lib/format";

export async function GET(req: NextRequest) {
  try {
    // STRICT RBAC: Only Super Admin can list all employees
    await requireAdmin(req);
    await connectDB();

    const { searchParams } = new URL(req.url);
    const search = (searchParams.get("search") || "").trim();
    const department = (searchParams.get("department") || "").trim();
    const status = (searchParams.get("status") || "").trim();
    const page = Math.max(1, Number(searchParams.get("page") || 1));
    const limit = Math.min(100, Math.max(1, Number(searchParams.get("limit") || 50)));

    const filter: Record<string, unknown> = {};
    if (search) {
      const rx = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      filter.$or = [{ fullName: rx }, { email: rx }, { employeeCode: rx }, { designation: rx }, { mobile: rx }];
    }
    if (department && department !== "all") filter.department = department;
    if (status && status !== "all") filter.status = status;

    const [employees, total] = await Promise.all([
      Employee.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .select("-changeHistory")
        .lean(),
      Employee.countDocuments(filter),
    ]);

    const sanitizedEmployees = employees.map((e) => ({
      ...e,
      profilePhotoUrl: e.profilePhotoUrl ? `/api/employees/${e._id}/photo` : "",
    }));

    return ok(sanitizedEmployees, 200, { page, limit, total, totalPages: Math.ceil(total / limit) });
  } catch (err) {
    return fail(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const admin = await requireAdmin(req);
    const body = await req.json();
    const parsed = createEmployeeSchema.parse(body);

    await connectDB();
    const settings = await getCompanySettings();

    const existingEmail = await Employee.findOne({ email: parsed.email }).lean();
    if (existingEmail) {
      throw new AppError("An employee with this email already exists.", 409, "DUPLICATE_EMAIL");
    }
    const existingUser = await User.findOne({ email: parsed.email }).lean();
    if (existingUser) {
      throw new AppError("A user login with this email already exists.", 409, "DUPLICATE_USER");
    }

    const employeeCode = await generateNextEmployeeCode();

    let reportingManagerName = "";
    if (parsed.reportingManager) {
      const mgr = await Employee.findById(parsed.reportingManager).select("fullName").lean();
      reportingManagerName = mgr?.fullName ?? "";
    }

    const monthlyFixed = roundMoney(parsed.monthlyFixedSalary);
    const basicSalary = roundMoney(parsed.basicSalary || 0);
    const hra = roundMoney(parsed.hra || 0);
    const otherAllowances = roundMoney(parsed.otherAllowances || 0);

    const salaryEffectiveDate = parsed.salaryEffectiveDate || parsed.joiningDate;
    const tempPassword =
      parsed.initialPassword || `HS@${crypto.randomBytes(4).toString("hex")}`;
    const passwordHash = await hashPassword(tempPassword);

    const employee = await Employee.create({
      employeeCode,
      fullName: parsed.fullName,
      fatherName: parsed.fatherName,
      dateOfBirth: parsed.dateOfBirth,
      gender: parsed.gender,
      mobile: parsed.mobile,
      email: parsed.email,
      currentAddress: parsed.currentAddress,
      permanentAddress: parsed.permanentAddress,
      emergencyContactName: parsed.emergencyContactName,
      emergencyContactPhone: parsed.emergencyContactPhone,
      emergencyContactRelation: parsed.emergencyContactRelation,
      bloodGroup: parsed.bloodGroup,
      designation: parsed.designation,
      department: parsed.department,
      joiningDate: parsed.joiningDate,
      employmentType: parsed.employmentType,
      reportingManager: parsed.reportingManager || null,
      reportingManagerName,
      status: parsed.status,
      workLocation: parsed.workLocation,
      workingDays: parsed.workingDays?.length ? parsed.workingDays : settings.workingDays,
      weeklyOffDays: parsed.weeklyOffDays?.length ? parsed.weeklyOffDays : settings.weeklyOffDays,
      shiftStart: parsed.shiftStart,
      shiftEnd: parsed.shiftEnd,
      monthlyFixedSalary: monthlyFixed,
      basicSalary,
      hra,
      otherAllowances,
      incentives: roundMoney(parsed.incentives || 0),
      overtimeRate: roundMoney(parsed.overtimeRate || 0),
      pfApplicable: parsed.pfApplicable,
      esiApplicable: parsed.esiApplicable,
      salaryEffectiveDate,
      salaryPaymentMethod: parsed.salaryPaymentMethod,
      bankAccountName: parsed.bankAccountName,
      bankAccountNumber: parsed.bankAccountNumber,
      bankIfsc: parsed.bankIfsc,
      panNumber: parsed.panNumber,
      aadhaarMasked: parsed.aadhaarMasked,
      leaveQuota: parsed.leaveQuota
        ? {
            paid: parsed.leaveQuota.paid ?? null,
            casual: parsed.leaveQuota.casual ?? null,
            sick: parsed.leaveQuota.sick ?? null,
            emergency: parsed.leaveQuota.emergency ?? null,
          }
        : undefined,
      isActive: parsed.status === "active",
    });

    const user = await User.create({
      email: parsed.email,
      username: employeeCode.toLowerCase(),
      passwordHash,
      adminSavedPasswordEnc: encryptSecret(tempPassword),
      role: "employee",
      fullName: parsed.fullName,
      employee: employee._id,
      isActive: parsed.status === "active",
      mustChangePassword: !parsed.initialPassword,
    });

    employee.user = user._id;
    await employee.save();

    await SalaryStructure.create({
      employee: employee._id,
      effectiveFrom: salaryEffectiveDate,
      monthlyFixedSalary: monthlyFixed,
      basicSalary,
      hra,
      otherAllowances,
      defaultIncentives: roundMoney(parsed.incentives || 0),
      overtimeRatePerHour: roundMoney(parsed.overtimeRate || 0),
      pfApplicable: parsed.pfApplicable,
      pfEmployeeRate: settings.payrollPolicy.pfDefaultRate,
      esiApplicable: parsed.esiApplicable,
      esiEmployeeRate: settings.payrollPolicy.esiDefaultRate,
      paymentMethod: parsed.salaryPaymentMethod,
      notes: "Initial salary structure on onboarding",
      isActive: true,
      createdBy: admin.id,
    });

    await recordAudit({
      actor: admin,
      action: "EMPLOYEE_CREATED",
      entityType: "employee",
      entityId: String(employee._id),
      summary: `Created employee ${employee.fullName} (${employee.employeeCode})`,
      after: { employeeCode, fullName: employee.fullName, department: employee.department, monthlyFixed },
      req,
    });

    return ok(
      {
        employee,
        credentials: {
          email: parsed.email,
          temporaryPassword: parsed.initialPassword ? undefined : tempPassword,
        },
      },
      201
    );
  } catch (err) {
    return fail(err);
  }
}
