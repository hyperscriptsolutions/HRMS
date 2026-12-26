import assert from "node:assert/strict";
import { calculateMonthlyPayroll } from "../src/lib/payroll-engine";
import { getMonthDates, getWeekdayName } from "../src/lib/format";

function makeBaseSettings(overrides: Record<string, unknown> = {}) {
  return {
    weeklyOffDays: ["Sunday"],
    holidays: [],
    standardWorkHoursPerDay: 8,
    shortLeavePolicy: {
      monthlyLimit: 2,
      maxHoursPerLeave: 2,
      deductAfterLimit: true,
      deductionMode: "hourly" as const,
      fixedDeductionAmount: 300,
    },
    payrollPolicy: {
      salaryDivisorMode: "working_days" as const,
      halfDayDeductionFactor: 0.5,
      deductUnapprovedAbsents: true,
      treatUnmarkedAsAbsent: false,
      pfDefaultRate: 12,
      esiDefaultRate: 0.75,
      overtimeMultiplier: 1.5,
    },
    ...overrides,
  };
}

function runTests() {
  console.log("Running Hyperscript HRMS Payroll Calculation Verification...\n");

  // Scenario 1: Exact example from specification (Rahul Sharma: ₹20,000, 26 working days)
  // Using November 2026 (30 days, 5 Sundays -> 25 working days; let's use April 2026: 30 days, 4 Sundays -> 26 working days!)
  const month26 = "2026-04";
  const workDates = getMonthDates(month26).filter((d) => getWeekdayName(d) !== "Sunday");
  assert.equal(workDates.length, 26, "April 2026 should have exactly 26 Mon-Sat working days");

  const att1 = workDates.map((date, idx) => {
    if (idx < 22) return { date, status: "present" as const, lateMinutes: 0, overtimeMinutes: 0, linkedLeave: null };
    if (idx < 24) return { date, status: "approved_leave" as const, lateMinutes: 0, overtimeMinutes: 0, linkedLeave: null };
    if (idx === 24) return { date, status: "approved_leave" as const, lateMinutes: 0, overtimeMinutes: 0, linkedLeave: null };
    return { date, status: "absent" as const, lateMinutes: 0, overtimeMinutes: 0, linkedLeave: null };
  });

  const res1 = calculateMonthlyPayroll({
    month: month26,
    employee: {
      weeklyOffDays: ["Sunday"],
      monthlyFixedSalary: 20000,
      basicSalary: 10000,
      hra: 5000,
      otherAllowances: 5000,
      incentives: 0,
      overtimeRate: 150,
      pfApplicable: false,
      esiApplicable: false,
      joiningDate: "2024-01-01",
    },
    settings: makeBaseSettings(),
    attendanceRecords: att1,
    approvedLeaves: [
      { startDate: workDates[22], endDate: workDates[23], isPaid: true, leaveType: "casual", numberOfDays: 2 },
      { startDate: workDates[24], endDate: workDates[24], isPaid: false, leaveType: "unpaid", numberOfDays: 1 },
    ],
    shortLeaves: [],
  });

  assert.equal(res1.metrics.scheduledWorkingDays, 26);
  assert.equal(res1.metrics.dailySalary, 769.23);
  assert.equal(res1.metrics.presentDays, 22);
  assert.equal(res1.metrics.paidLeaveDays, 2);
  assert.equal(res1.metrics.unpaidLeaveDays, 1);
  assert.equal(res1.metrics.absentDays, 1);
  assert.equal(res1.deductions.unpaidLeaveDeduction, 769.23);
  assert.equal(res1.deductions.absentDeduction, 769.23);
  assert.equal(res1.deductions.totalDeductions, 1538.46);
  assert.equal(res1.netSalary, 18461.54);
  assert.equal(res1.metrics.payableDays, 24);
  console.log("✅ Scenario 1 passed: Rahul Sharma (₹20,000 ÷ 26 = ₹769.23, net ₹18,461.54)");

  // Scenario 2: Short leaves — 2 within allowance (₹0 deduction), 3rd approved exceeds allowance (hourly deduction)
  const res2 = calculateMonthlyPayroll({
    month: month26,
    employee: {
      weeklyOffDays: ["Sunday"],
      monthlyFixedSalary: 20000,
      basicSalary: 10000,
      hra: 5000,
      otherAllowances: 5000,
      incentives: 0,
      overtimeRate: 150,
      pfApplicable: false,
      esiApplicable: false,
      joiningDate: "2024-01-01",
    },
    settings: makeBaseSettings(),
    attendanceRecords: workDates.map((d) => ({
      date: d,
      status: "present" as const,
      lateMinutes: 0,
      overtimeMinutes: 0,
      linkedLeave: null,
    })),
    approvedLeaves: [],
    shortLeaves: [
      { date: workDates[1], durationMinutes: 120, status: "approved", category: "within_allowance" },
      { date: workDates[4], durationMinutes: 120, status: "approved", category: "within_allowance" },
      { date: workDates[9], durationMinutes: 120, status: "approved", category: "exceeding_allowance" },
      { date: workDates[12], durationMinutes: 120, status: "rejected", category: "unapproved" },
    ],
  });
  assert.equal(res2.metrics.shortLeaveWithinAllowance, 2);
  assert.equal(res2.metrics.shortLeaveExceedingAllowance, 1);
  assert.equal(res2.metrics.excessShortLeaveMinutes, 120);
  // Hourly rate = 769.23 / 8 = 96.15 -> 2 hours = 192.30
  assert.equal(res2.deductions.shortLeaveDeduction, 192.3);
  console.log("✅ Scenario 2 passed: Short leave allowance (2 free, 3rd deducts 2h = ₹192.30, rejected ignored)");

  // Scenario 3: No double deduction when absent overlaps approved paid leave
  const res3 = calculateMonthlyPayroll({
    month: month26,
    employee: {
      weeklyOffDays: ["Sunday"],
      monthlyFixedSalary: 30000,
      basicSalary: 15000,
      hra: 7500,
      otherAllowances: 7500,
      incentives: 1000,
      overtimeRate: 200,
      pfApplicable: true,
      esiApplicable: false,
      joiningDate: "2024-01-01",
    },
    settings: makeBaseSettings({
      payrollPolicy: {
        salaryDivisorMode: "fixed_30",
        halfDayDeductionFactor: 0.5,
        deductUnapprovedAbsents: true,
        treatUnmarkedAsAbsent: false,
        pfDefaultRate: 12,
        esiDefaultRate: 0.75,
        overtimeMultiplier: 1.5,
      },
    }),
    attendanceRecords: [
      { date: workDates[0], status: "absent", lateMinutes: 0, overtimeMinutes: 120, linkedLeave: null },
      { date: workDates[1], status: "half_day", lateMinutes: 0, overtimeMinutes: 0, linkedLeave: null },
    ],
    approvedLeaves: [
      { startDate: workDates[0], endDate: workDates[0], isPaid: true, leaveType: "sick", numberOfDays: 1 },
    ],
    shortLeaves: [],
  });
  assert.equal(res3.metrics.dailySalary, 1000);
  assert.equal(res3.metrics.absentDays, 0, "Approved paid leave must override absent");
  assert.equal(res3.metrics.paidLeaveDays, 1);
  assert.equal(res3.deductions.absentDeduction, 0);
  assert.equal(res3.deductions.halfDayDeduction, 500);
  assert.equal(res3.deductions.pfDeduction, 1800); // 12% of 15000
  assert.equal(res3.earnings.overtime, 400); // 2h * 200
  assert.equal(res3.earnings.grossSalary, 31400);
  assert.equal(res3.netSalary, 29100);
  console.log("✅ Scenario 3 passed: Fixed-30 divisor, PF, OT, half-day, and no double deduction");

  console.log("\n🎉 All payroll calculation verification checks passed!");
}

runTests();
