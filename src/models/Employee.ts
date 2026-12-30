import mongoose, { Schema, Document, Model } from "mongoose";

export type EmployeeStatus = "active" | "inactive" | "resigned";
export type EmploymentType = "full_time" | "part_time" | "contract" | "intern" | "probation";

export interface IEmployeeChangeEntry {
  field: string;
  previousValue: unknown;
  newValue: unknown;
  changedBy: mongoose.Types.ObjectId;
  changedByName: string;
  reason?: string;
  changedAt: Date;
}

export interface IEmployee extends Document {
  employeeCode: string;
  user?: mongoose.Types.ObjectId | null;
  // Personal
  fullName: string;
  profilePhotoUrl?: string;
  fatherName: string;
  dateOfBirth: string;
  gender: "male" | "female" | "other";
  mobile: string;
  email: string;
  currentAddress: string;
  permanentAddress: string;
  emergencyContactName: string;
  emergencyContactPhone: string;
  emergencyContactRelation?: string;
  bloodGroup?: string;
  // Employment
  designation: string;
  department: string;
  joiningDate: string;
  employmentType: EmploymentType;
  reportingManager?: mongoose.Types.ObjectId | null;
  reportingManagerName?: string;
  status: EmployeeStatus;
  workLocation: string;
  workingDays: string[];
  weeklyOffDays: string[];
  shiftStart: string;
  shiftEnd: string;
  // Salary Summary (current active structure mirror for fast listing)
  monthlyFixedSalary: number;
  basicSalary: number;
  hra: number;
  otherAllowances: number;
  incentives: number;
  overtimeRate: number;
  pfApplicable: boolean;
  esiApplicable: boolean;
  salaryEffectiveDate: string;
  salaryPaymentMethod: "bank_transfer" | "upi" | "cash" | "cheque";
  bankAccountName?: string;
  bankAccountNumber?: string;
  bankIfsc?: string;
  panNumber?: string;
  aadhaarMasked?: string;
  // Optional per-employee monthly leave / holiday allowance overrides
  leaveQuota?: {
    paid?: number | null;
    casual?: number | null;
    sick?: number | null;
    emergency?: number | null;
  };
  // History
  changeHistory: IEmployeeChangeEntry[];
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const ChangeEntrySchema = new Schema<IEmployeeChangeEntry>(
  {
    field: { type: String, required: true },
    previousValue: { type: Schema.Types.Mixed },
    newValue: { type: Schema.Types.Mixed },
    changedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    changedByName: { type: String, required: true },
    reason: { type: String, default: "" },
    changedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const EmployeeSchema = new Schema<IEmployee>(
  {
    employeeCode: { type: String, required: true, unique: true, uppercase: true, trim: true, index: true },
    user: { type: Schema.Types.ObjectId, ref: "User", default: null, index: true },
    fullName: { type: String, required: true, trim: true, index: true },
    profilePhotoUrl: { type: String, default: "" },
    fatherName: { type: String, default: "", trim: true },
    dateOfBirth: { type: String, default: "" },
    gender: { type: String, enum: ["male", "female", "other"], default: "male" },
    mobile: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    currentAddress: { type: String, default: "" },
    permanentAddress: { type: String, default: "" },
    emergencyContactName: { type: String, default: "" },
    emergencyContactPhone: { type: String, default: "" },
    emergencyContactRelation: { type: String, default: "" },
    bloodGroup: { type: String, default: "" },
    designation: { type: String, required: true, trim: true },
    department: { type: String, required: true, trim: true, index: true },
    joiningDate: { type: String, required: true },
    employmentType: {
      type: String,
      enum: ["full_time", "part_time", "contract", "intern", "probation"],
      default: "full_time",
    },
    reportingManager: { type: Schema.Types.ObjectId, ref: "Employee", default: null },
    reportingManagerName: { type: String, default: "" },
    status: { type: String, enum: ["active", "inactive", "resigned"], default: "active", index: true },
    workLocation: { type: String, default: "Head Office" },
    workingDays: {
      type: [String],
      default: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
    },
    weeklyOffDays: { type: [String], default: ["Sunday"] },
    shiftStart: { type: String, default: "09:30" },
    shiftEnd: { type: String, default: "18:30" },
    monthlyFixedSalary: { type: Number, required: true, min: 0 },
    basicSalary: { type: Number, default: 0, min: 0 },
    hra: { type: Number, default: 0, min: 0 },
    otherAllowances: { type: Number, default: 0, min: 0 },
    incentives: { type: Number, default: 0, min: 0 },
    overtimeRate: { type: Number, default: 0, min: 0 },
    pfApplicable: { type: Boolean, default: false },
    esiApplicable: { type: Boolean, default: false },
    salaryEffectiveDate: { type: String, required: true },
    salaryPaymentMethod: {
      type: String,
      enum: ["bank_transfer", "upi", "cash", "cheque"],
      default: "bank_transfer",
    },
    bankAccountName: { type: String, default: "" },
    bankAccountNumber: { type: String, default: "" },
    bankIfsc: { type: String, default: "" },
    panNumber: { type: String, default: "" },
    aadhaarMasked: { type: String, default: "" },
    leaveQuota: {
      paid: { type: Number, default: null, min: 0 },
      casual: { type: Number, default: null, min: 0 },
      sick: { type: Number, default: null, min: 0 },
      emergency: { type: Number, default: null, min: 0 },
    },
    changeHistory: { type: [ChangeEntrySchema], default: [] },
    isActive: { type: Boolean, default: true, index: true },
  },
  { timestamps: true }
);

export const Employee: Model<IEmployee> =
  mongoose.models.Employee || mongoose.model<IEmployee>("Employee", EmployeeSchema);
