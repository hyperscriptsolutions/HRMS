import { dayjs, getMonthDates, getWeekdayName, parseTimeToMinutes, roundMoney } from "./format";
import type { ICompanySettings } from "@/models/CompanySettings";
import type { IAttendance } from "@/models/Attendance";
import type { ILeaveRequest } from "@/models/LeaveRequest";
import type { IShortLeaveRequest } from "@/models/ShortLeaveRequest";
import type { ISalaryStructure } from "@/models/SalaryStructure";
import type { IEmployee } from "@/models/Employee";

export interface AttendanceTimeMetrics {
  workingMinutes: number;
  lateMinutes: number;
  earlyDepartureMinutes: number;
  overtimeMinutes: number;
}

export function computeAttendanceTimeMetrics(
  checkIn: string | undefined,
  checkOut: string | undefined,
  shiftStart: string,
  shiftEnd: string,
  lateGraceMinutes: number,
  earlyDepartureGraceMinutes: number
): AttendanceTimeMetrics {
  const inMin = parseTimeToMinutes(checkIn);
  const outMin = parseTimeToMinutes(checkOut);
  const shiftStartMin = parseTimeToMinutes(shiftStart) ?? 570; // 09:30
  const shiftEndMin = parseTimeToMinutes(shiftEnd) ?? 1110; // 18:30

  if (inMin === null && outMin === null) {
    return { workingMinutes: 0, lateMinutes: 0, earlyDepartureMinutes: 0, overtimeMinutes: 0 };
  }

  let lateMinutes = 0;
  if (inMin !== null && inMin > shiftStartMin + lateGraceMinutes) {
    lateMinutes = inMin - shiftStartMin;
  }

  let earlyDepartureMinutes = 0;
  let overtimeMinutes = 0;
  if (outMin !== null) {
    if (outMin < shiftEndMin - earlyDepartureGraceMinutes) {
      earlyDepartureMinutes = shiftEndMin - outMin;
    } else if (outMin > shiftEndMin + 30) {
      overtimeMinutes = outMin - shiftEndMin;
    }
  }

  let workingMinutes = 0;
  if (inMin !== null && outMin !== null && outMin > inMin) {
    workingMinutes = outMin - inMin;
  }

  return { workingMinutes, lateMinutes, earlyDepartureMinutes, overtimeMinutes };
}

export interface PayrollCalculationInput {
  month: string; // YYYY-MM
  employee: Pick<
    IEmployee,
    | "weeklyOffDays"
    | "monthlyFixedSalary"
    | "basicSalary"
    | "hra"
    | "otherAllowances"
    | "incentives"
    | "overtimeRate"
    | "pfApplicable"
    | "esiApplicable"
    | "joiningDate"
  >;
  salaryStructure?: Pick<
    ISalaryStructure,
    | "monthlyFixedSalary"
    | "basicSalary"
    | "hra"
    | "otherAllowances"
    | "defaultIncentives"
    | "overtimeRatePerHour"
    | "pfApplicable"
    | "pfEmployeeRate"
    | "esiApplicable"
    | "esiEmployeeRate"
  > | null;
  settings: Pick<
    ICompanySettings,
    "weeklyOffDays" | "holidays" | "standardWorkHoursPerDay" | "shortLeavePolicy" | "payrollPolicy"
  >;
  attendanceRecords: Array<
    Pick<IAttendance, "date" | "status" | "lateMinutes" | "overtimeMinutes" | "linkedLeave">
  >;
  approvedLeaves: Array<
    Pick<ILeaveRequest, "startDate" | "endDate" | "isPaid" | "leaveType" | "numberOfDays">
  >;
  shortLeaves: Array<
    Pick<IShortLeaveRequest, "date" | "durationMinutes" | "status" | "category">
  >;
  overrides?: {
    incentives?: number;
    bonus?: number;
    overtimeHours?: number;
    otherDeductions?: number;
  };
}

export interface PayrollCalculationResult {
  calculationRulesSnapshot: {
    salaryDivisorMode: "calendar_days" | "fixed_30" | "working_days";
    divisor: number;
    monthlyFixedSalary: number;
    halfDayDeductionFactor: number;
    shortLeaveMonthlyLimit: number;
    shortLeaveMaxHours: number;
    shortLeaveDeductionMode: "hourly" | "half_day_per_excess" | "fixed_per_excess";
    shortLeaveFixedDeduction: number;
    overtimeRatePerHour: number;
    pfApplicable: boolean;
    pfEmployeeRate: number;
    esiApplicable: boolean;
    esiEmployeeRate: number;
  };
  metrics: {
    calendarDays: number;
    scheduledWorkingDays: number;
    salaryDivisor: number;
    dailySalary: number;
    hourlySalary: number;
    presentDays: number;
    halfDays: number;
    paidLeaveDays: number;
    unpaidLeaveDays: number;
    absentDays: number;
    weeklyOffDays: number;
    holidayDays: number;
    payableDays: number;
    lateArrivals: number;
    shortLeaveApprovedCount: number;
    shortLeaveWithinAllowance: number;
    shortLeaveExceedingAllowance: number;
    excessShortLeaveMinutes: number;
    overtimeHours: number;
  };
  earnings: {
    basicSalary: number;
    hra: number;
    otherAllowances: number;
    incentives: number;
    overtime: number;
    bonus: number;
    adjustmentAdditions: number;
    grossSalary: number;
  };
  deductions: {
    unpaidLeaveDeduction: number;
    absentDeduction: number;
    halfDayDeduction: number;
    shortLeaveDeduction: number;
    pfDeduction: number;
    esiDeduction: number;
    otherDeductions: number;
    adjustmentDeductions: number;
    totalDeductions: number;
  };
  netSalary: number;
}

/**
 * Pure, deterministic payroll calculation engine.
 * Guarantees:
 * - Weekly offs & holidays never count as absent.
 * - Approved paid leaves never cause salary deductions.
 * - Unpaid leaves and absents are never double-counted for the same calendar date.
 * - Short-leave deductions strictly follow Admin-configured monthly allowance & mode.
 */
export function calculateMonthlyPayroll(input: PayrollCalculationInput): PayrollCalculationResult {
  const { month, employee, salaryStructure, settings, attendanceRecords, approvedLeaves, shortLeaves, overrides } = input;

  const dates = getMonthDates(month);
  const calendarDays = dates.length;
  const holidaySet = new Set(
    (settings.holidays || [])
      .filter((h) => h.date.startsWith(`${month}-`))
      .map((h) => h.date)
  );
  const weeklyOffSet = new Set(
    (employee.weeklyOffDays?.length ? employee.weeklyOffDays : settings.weeklyOffDays || ["Sunday"]).map(
      (d) => d.toLowerCase()
    )
  );

  // Build maps by date so every date is categorized EXACTLY ONCE (prevents double deductions)
  const attendanceMap = new Map(attendanceRecords.map((a) => [a.date, a]));
  const paidLeaveDates = new Set<string>();
  const unpaidLeaveDates = new Set<string>();

  for (const lv of approvedLeaves) {
    let cursor = dayjs(lv.startDate);
    const end = dayjs(lv.endDate);
    while (cursor.isBefore(end, "day") || cursor.isSame(end, "day")) {
      const ds = cursor.format("YYYY-MM-DD");
      if (ds.startsWith(`${month}-`)) {
        if (lv.isPaid && lv.leaveType !== "unpaid") {
          paidLeaveDates.add(ds);
        } else {
          unpaidLeaveDates.add(ds);
        }
      }
      cursor = cursor.add(1, "day");
    }
  }

  let scheduledWorkingDays = 0;
  let presentDays = 0;
  let halfDays = 0;
  let paidLeaveDays = 0;
  let unpaidLeaveDays = 0;
  let absentDays = 0;
  let weeklyOffDays = 0;
  let holidayDays = 0;
  let lateArrivals = 0;
  let overtimeMinutesFromAttendance = 0;

  for (const date of dates) {
    const weekday = getWeekdayName(date).toLowerCase();
    const isWeeklyOff = weeklyOffSet.has(weekday);
    const isHoliday = holidaySet.has(date);
    const record = attendanceMap.get(date);

    // Count scheduled working days excluding weekly offs and holidays
    if (!isWeeklyOff && !isHoliday) {
      scheduledWorkingDays += 1;
    }

    if (record) {
      if (record.lateMinutes > 0) lateArrivals += 1;
      overtimeMinutesFromAttendance += record.overtimeMinutes || 0;

      if (record.status === "present" || record.status === "short_leave") {
        presentDays += 1;
        continue;
      }
      if (record.status === "half_day") {
        halfDays += 1;
        continue;
      }
      if (record.status === "weekly_off") {
        weeklyOffDays += 1;
        continue;
      }
      if (record.status === "holiday") {
        holidayDays += 1;
        continue;
      }
      if (record.status === "approved_leave") {
        if (unpaidLeaveDates.has(date)) {
          unpaidLeaveDays += 1;
        } else {
          paidLeaveDays += 1;
        }
        continue;
      }
      if (record.status === "absent") {
        // Check if an approved leave overrides this date to avoid double deduction
        if (paidLeaveDates.has(date)) {
          paidLeaveDays += 1;
        } else if (unpaidLeaveDates.has(date)) {
          unpaidLeaveDays += 1;
        } else {
          absentDays += 1;
        }
        continue;
      }
    }

    // No explicit attendance record for this date
    if (isHoliday) {
      holidayDays += 1;
    } else if (isWeeklyOff) {
      weeklyOffDays += 1;
    } else if (paidLeaveDates.has(date)) {
      paidLeaveDays += 1;
    } else if (unpaidLeaveDates.has(date)) {
      unpaidLeaveDays += 1;
    } else if (settings.payrollPolicy.treatUnmarkedAsAbsent) {
      absentDays += 1;
    }
  }

  // Salary structure values
  const monthlyFixedSalary = roundMoney(
    salaryStructure?.monthlyFixedSalary ?? employee.monthlyFixedSalary ?? 0
  );
  const rawBasic = salaryStructure?.basicSalary ?? employee.basicSalary ?? 0;
  const rawHra = salaryStructure?.hra ?? employee.hra ?? 0;
  const rawOther = salaryStructure?.otherAllowances ?? employee.otherAllowances ?? 0;

  let basicSalary = rawBasic;
  let hra = rawHra;
  let otherAllowances = rawOther;
  if (basicSalary + hra + otherAllowances === 0 && monthlyFixedSalary > 0) {
    basicSalary = roundMoney(monthlyFixedSalary * 0.5);
    hra = roundMoney(monthlyFixedSalary * 0.25);
    otherAllowances = roundMoney(monthlyFixedSalary - basicSalary - hra);
  }

  const pfApplicable = salaryStructure?.pfApplicable ?? employee.pfApplicable ?? false;
  const pfEmployeeRate = salaryStructure?.pfEmployeeRate ?? settings.payrollPolicy.pfDefaultRate ?? 12;
  const esiApplicable = salaryStructure?.esiApplicable ?? employee.esiApplicable ?? false;
  const esiEmployeeRate = salaryStructure?.esiEmployeeRate ?? settings.payrollPolicy.esiDefaultRate ?? 0.75;

  // Determine salary divisor based on Admin configuration
  const divisorMode = settings.payrollPolicy.salaryDivisorMode || "working_days";
  let divisor = scheduledWorkingDays || 26;
  if (divisorMode === "calendar_days") divisor = calendarDays || 30;
  else if (divisorMode === "fixed_30") divisor = 30;

  const dailySalary = divisor > 0 ? roundMoney(monthlyFixedSalary / divisor) : 0;
  const workHours = settings.standardWorkHoursPerDay || 8;
  const hourlySalary = workHours > 0 ? roundMoney(dailySalary / workHours) : 0;

  const halfDayFactor = settings.payrollPolicy.halfDayDeductionFactor ?? 0.5;

  // Short leave policy calculations (approved short leaves only; pending/rejected never auto-deduct here)
  const approvedShortLeaves = shortLeaves.filter((s) => s.status === "approved");
  const slPolicy = settings.shortLeavePolicy;
  const maxMinutesPerLeave = Math.round((slPolicy.maxHoursPerLeave || 2) * 60);

  let shortLeaveWithinAllowance = 0;
  let shortLeaveExceedingAllowance = 0;
  let excessShortLeaveMinutes = 0;

  approvedShortLeaves.forEach((sl, index) => {
    const withinCount = index < slPolicy.monthlyLimit;
    if (withinCount) {
      shortLeaveWithinAllowance += 1;
      if (sl.durationMinutes > maxMinutesPerLeave) {
        excessShortLeaveMinutes += sl.durationMinutes - maxMinutesPerLeave;
      }
    } else {
      shortLeaveExceedingAllowance += 1;
      excessShortLeaveMinutes += sl.durationMinutes;
    }
  });

  let shortLeaveDeduction = 0;
  if (slPolicy.deductAfterLimit && (shortLeaveExceedingAllowance > 0 || excessShortLeaveMinutes > 0)) {
    if (slPolicy.deductionMode === "hourly") {
      shortLeaveDeduction = roundMoney((excessShortLeaveMinutes / 60) * hourlySalary);
    } else if (slPolicy.deductionMode === "half_day_per_excess") {
      shortLeaveDeduction = roundMoney(shortLeaveExceedingAllowance * dailySalary * halfDayFactor);
    } else if (slPolicy.deductionMode === "fixed_per_excess") {
      shortLeaveDeduction = roundMoney(shortLeaveExceedingAllowance * (slPolicy.fixedDeductionAmount || 0));
    }
  }

  // Deductions
  const unpaidLeaveDeduction = roundMoney(unpaidLeaveDays * dailySalary);
  const absentDeduction = settings.payrollPolicy.deductUnapprovedAbsents
    ? roundMoney(absentDays * dailySalary)
    : 0;
  const halfDayDeduction = roundMoney(halfDays * dailySalary * halfDayFactor);
  const pfDeduction = pfApplicable ? roundMoney((basicSalary * pfEmployeeRate) / 100) : 0;
  const esiDeduction = esiApplicable ? roundMoney((monthlyFixedSalary * esiEmployeeRate) / 100) : 0;
  const otherDeductions = roundMoney(overrides?.otherDeductions ?? 0);

  // Overtime & earnings
  const overtimeRatePerHour =
    salaryStructure?.overtimeRatePerHour ??
    employee.overtimeRate ??
    roundMoney(hourlySalary * (settings.payrollPolicy.overtimeMultiplier || 1));
  const overtimeHours = roundMoney(
    overrides?.overtimeHours !== undefined
      ? overrides.overtimeHours
      : overtimeMinutesFromAttendance / 60
  );
  const overtime = roundMoney(overtimeHours * overtimeRatePerHour);
  const incentives = roundMoney(
    overrides?.incentives !== undefined
      ? overrides.incentives
      : salaryStructure?.defaultIncentives ?? employee.incentives ?? 0
  );
  const bonus = roundMoney(overrides?.bonus ?? 0);

  const grossSalary = roundMoney(
    basicSalary + hra + otherAllowances + incentives + overtime + bonus
  );
  const totalDeductions = roundMoney(
    unpaidLeaveDeduction +
      absentDeduction +
      halfDayDeduction +
      shortLeaveDeduction +
      pfDeduction +
      esiDeduction +
      otherDeductions
  );
  const netSalary = roundMoney(Math.max(0, grossSalary - totalDeductions));

  const payableDays = roundMoney(
    presentDays + paidLeaveDays + halfDays * (1 - halfDayFactor)
  );

  return {
    calculationRulesSnapshot: {
      salaryDivisorMode: divisorMode,
      divisor,
      monthlyFixedSalary,
      halfDayDeductionFactor: halfDayFactor,
      shortLeaveMonthlyLimit: slPolicy.monthlyLimit,
      shortLeaveMaxHours: slPolicy.maxHoursPerLeave,
      shortLeaveDeductionMode: slPolicy.deductionMode,
      shortLeaveFixedDeduction: slPolicy.fixedDeductionAmount,
      overtimeRatePerHour,
      pfApplicable,
      pfEmployeeRate,
      esiApplicable,
      esiEmployeeRate,
    },
    metrics: {
      calendarDays,
      scheduledWorkingDays,
      salaryDivisor: divisor,
      dailySalary,
      hourlySalary,
      presentDays,
      halfDays,
      paidLeaveDays,
      unpaidLeaveDays,
      absentDays,
      weeklyOffDays,
      holidayDays,
      payableDays,
      lateArrivals,
      shortLeaveApprovedCount: approvedShortLeaves.length,
      shortLeaveWithinAllowance,
      shortLeaveExceedingAllowance,
      excessShortLeaveMinutes,
      overtimeHours,
    },
    earnings: {
      basicSalary,
      hra,
      otherAllowances,
      incentives,
      overtime,
      bonus,
      adjustmentAdditions: 0,
      grossSalary,
    },
    deductions: {
      unpaidLeaveDeduction,
      absentDeduction,
      halfDayDeduction,
      shortLeaveDeduction,
      pfDeduction,
      esiDeduction,
      otherDeductions,
      adjustmentDeductions: 0,
      totalDeductions,
    },
    netSalary,
  };
}
