export const DOCUMENT_CATEGORIES = [
  { value: "aadhaar_card", label: "Aadhaar Card" },
  { value: "pan_card", label: "PAN Card" },
  { value: "resume", label: "Resume" },
  { value: "educational_certificate", label: "Educational Certificate" },
  { value: "experience_certificate", label: "Experience Certificate" },
  { value: "offer_letter", label: "Offer Letter" },
  { value: "appointment_letter", label: "Appointment Letter" },
  { value: "joining_letter", label: "Joining Letter" },
  { value: "salary_slip", label: "Salary Slip" },
  { value: "other", label: "Other Document" },
] as const;

export const DOCUMENT_CATEGORY_LABELS: Record<string, string> = Object.fromEntries(
  DOCUMENT_CATEGORIES.map((c) => [c.value, c.label])
);

export const ATTENDANCE_STATUS_META: Record<
  string,
  { label: string; short: string; color: string; bg: string; border: string }
> = {
  present: {
    label: "Present",
    short: "P",
    color: "text-emerald-700",
    bg: "bg-emerald-50",
    border: "border-emerald-200",
  },
  absent: {
    label: "Absent",
    short: "A",
    color: "text-rose-700",
    bg: "bg-rose-50",
    border: "border-rose-200",
  },
  half_day: {
    label: "Half Day",
    short: "HD",
    color: "text-amber-700",
    bg: "bg-amber-50",
    border: "border-amber-200",
  },
  short_leave: {
    label: "Short Leave",
    short: "SL",
    color: "text-sky-700",
    bg: "bg-sky-50",
    border: "border-sky-200",
  },
  approved_leave: {
    label: "Approved Leave",
    short: "AL",
    color: "text-indigo-700",
    bg: "bg-indigo-50",
    border: "border-indigo-200",
  },
  weekly_off: {
    label: "Weekly Off",
    short: "WO",
    color: "text-slate-600",
    bg: "bg-slate-100",
    border: "border-slate-200",
  },
  holiday: {
    label: "Holiday",
    short: "H",
    color: "text-cyan-700",
    bg: "bg-cyan-50",
    border: "border-cyan-200",
  },
};

export const LEAVE_TYPE_LABELS: Record<string, string> = {
  paid: "Paid Leave",
  casual: "Casual Leave",
  sick: "Sick Leave",
  emergency: "Emergency Leave",
  unpaid: "Unpaid Leave",
  other: "Other Leave",
};

export const WEEKDAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
] as const;

export const DEPARTMENTS = [
  "Engineering",
  "Design & UX",
  "Sales & Growth",
  "Human Resources",
  "Finance & Accounts",
  "Operations",
  "Customer Success",
  "Marketing",
] as const;

export const PAYMENT_METHOD_LABELS: Record<string, string> = {
  bank_transfer: "Bank Transfer",
  upi: "UPI",
  cash: "Cash",
  cheque: "Cheque",
};

export const EMPLOYMENT_TYPE_LABELS: Record<string, string> = {
  full_time: "Full Time",
  part_time: "Part Time",
  contract: "Contract",
  intern: "Intern",
  probation: "Probation",
};
