import { z } from "zod";

export const loginSchema = z
  .object({
    identifier: z.string().trim().min(1, "Enter your email, Admin ID, or Employee ID").optional(),
    email: z.string().trim().min(1, "Enter your email, Admin ID, or Employee ID").optional(),
    password: z.string().min(6, "Password must be at least 6 characters"),
    rememberMe: z.boolean().optional().default(false),
  })
  .refine((data) => Boolean((data.identifier || data.email || "").trim()), {
    message: "Enter your email, Admin ID, or Employee ID",
    path: ["identifier"],
  });

export const createEmployeeSchema = z.object({
  fullName: z.string().min(2, "Full name is required").max(120),
  fatherName: z.string().max(120).optional().default(""),
  dateOfBirth: z.string().optional().default(""),
  gender: z.enum(["male", "female", "other"]).default("male"),
  mobile: z.string().min(8, "Valid mobile number is required").max(20),
  email: z.string().email("Valid email address is required").trim().toLowerCase(),
  currentAddress: z.string().max(500).optional().default(""),
  permanentAddress: z.string().max(500).optional().default(""),
  emergencyContactName: z.string().max(120).optional().default(""),
  emergencyContactPhone: z.string().max(20).optional().default(""),
  emergencyContactRelation: z.string().max(60).optional().default(""),
  bloodGroup: z.string().max(10).optional().default(""),
  designation: z.string().min(2, "Designation is required").max(120),
  department: z.string().min(2, "Department is required").max(100),
  joiningDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD format"),
  employmentType: z
    .enum(["full_time", "part_time", "contract", "intern", "probation"])
    .default("full_time"),
  reportingManager: z.string().optional().nullable(),
  status: z.enum(["active", "inactive", "resigned"]).default("active"),
  workLocation: z.string().max(120).optional().default("Head Office"),
  workingDays: z.array(z.string()).optional(),
  weeklyOffDays: z.array(z.string()).optional(),
  shiftStart: z.string().regex(/^\d{2}:\d{2}$/).default("09:30"),
  shiftEnd: z.string().regex(/^\d{2}:\d{2}$/).default("18:30"),
  monthlyFixedSalary: z.coerce.number().min(0),
  basicSalary: z.coerce.number().min(0).optional().default(0),
  hra: z.coerce.number().min(0).optional().default(0),
  otherAllowances: z.coerce.number().min(0).optional().default(0),
  incentives: z.coerce.number().min(0).optional().default(0),
  overtimeRate: z.coerce.number().min(0).optional().default(0),
  pfApplicable: z.boolean().optional().default(false),
  esiApplicable: z.boolean().optional().default(false),
  salaryEffectiveDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  salaryPaymentMethod: z.enum(["bank_transfer", "upi", "cash", "cheque"]).default("bank_transfer"),
  bankAccountName: z.string().max(120).optional().default(""),
  bankAccountNumber: z.string().max(40).optional().default(""),
  bankIfsc: z.string().max(20).optional().default(""),
  panNumber: z.string().max(20).optional().default(""),
  aadhaarMasked: z.string().max(20).optional().default(""),
  leaveQuota: z
    .object({
      paid: z.union([z.coerce.number().min(0).max(31), z.null()]).optional(),
      casual: z.union([z.coerce.number().min(0).max(31), z.null()]).optional(),
      sick: z.union([z.coerce.number().min(0).max(31), z.null()]).optional(),
      emergency: z.union([z.coerce.number().min(0).max(31), z.null()]).optional(),
    })
    .optional(),
  initialPassword: z.string().min(8, "Password must be at least 8 characters").optional(),
});

export const updateEmployeeSchema = createEmployeeSchema.partial().extend({
  reason: z.string().max(300).optional(),
  newPassword: z.string().min(8, "Password must be at least 8 characters").optional(),
});

export const salaryStructureSchema = z.object({
  effectiveFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD"),
  monthlyFixedSalary: z.coerce.number().min(0),
  basicSalary: z.coerce.number().min(0),
  hra: z.coerce.number().min(0).default(0),
  otherAllowances: z.coerce.number().min(0).default(0),
  defaultIncentives: z.coerce.number().min(0).default(0),
  overtimeRatePerHour: z.coerce.number().min(0).default(0),
  pfApplicable: z.boolean().default(false),
  pfEmployeeRate: z.coerce.number().min(0).max(100).default(12),
  esiApplicable: z.boolean().default(false),
  esiEmployeeRate: z.coerce.number().min(0).max(100).default(0.75),
  paymentMethod: z.enum(["bank_transfer", "upi", "cash", "cheque"]).default("bank_transfer"),
  notes: z.string().max(300).optional().default(""),
});

export const attendanceEntrySchema = z.object({
  employeeId: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  status: z.enum([
    "present",
    "absent",
    "half_day",
    "short_leave",
    "approved_leave",
    "weekly_off",
    "holiday",
  ]),
  checkIn: z.string().optional().default(""),
  checkOut: z.string().optional().default(""),
  remarks: z.string().max(300).optional().default(""),
  reason: z.string().max(300).optional().default(""),
});

export const leaveRequestSchema = z.object({
  leaveType: z.enum(["paid", "casual", "sick", "emergency", "unpaid", "other"]),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  reason: z.string().min(3, "Please provide a reason").max(600),
});

export const leaveReviewSchema = z.object({
  status: z.enum(["approved", "rejected"]),
  isPaid: z.boolean().optional(),
  reviewNote: z.string().max(400).optional().default(""),
});

export const shortLeaveRequestSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  fromTime: z.string().regex(/^\d{2}:\d{2}$/, "Use HH:mm format"),
  toTime: z.string().regex(/^\d{2}:\d{2}$/, "Use HH:mm format"),
  reason: z.string().min(3, "Please provide a reason").max(500),
});

export const shortLeaveReviewSchema = z.object({
  action: z.enum(["approve", "reject", "modify"]),
  fromTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  toTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  reviewNote: z.string().max(400).optional().default(""),
  reason: z.string().max(400).optional().default(""),
});

export const announcementSchema = z.object({
  title: z.string().min(3).max(160),
  body: z.string().min(5).max(3000),
  category: z.enum(["general", "policy", "holiday", "event", "payroll", "urgent"]).default("general"),
  priority: z.enum(["normal", "important", "urgent"]).default("normal"),
  targetDepartments: z.array(z.string()).optional().default([]),
  expiresAt: z.string().optional().nullable(),
  isActive: z.boolean().optional().default(true),
});

export const payrollAdjustSchema = z.object({
  type: z.enum(["earning", "deduction"]),
  label: z.string().min(2).max(120),
  amount: z.coerce.number().positive("Amount must be greater than zero"),
  reason: z.string().min(3, "Audit reason is required").max(400),
});

export const payrollUpdateDraftSchema = z.object({
  incentives: z.coerce.number().min(0).optional(),
  bonus: z.coerce.number().min(0).optional(),
  overtimeHours: z.coerce.number().min(0).optional(),
  otherDeductions: z.coerce.number().min(0).optional(),
  remarks: z.string().max(400).optional(),
  status: z.enum(["draft", "reviewed"]).optional(),
  paymentStatus: z.enum(["pending", "processed", "paid"]).optional(),
});
