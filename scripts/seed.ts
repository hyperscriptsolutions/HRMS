import fsSync from "node:fs";
import path from "node:path";
if (fsSync.existsSync(path.resolve(process.cwd(), ".env.local")) && typeof process.loadEnvFile === "function") {
  process.loadEnvFile(".env.local");
}
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import fs from "fs/promises";
import dayjs from "dayjs";

import { User } from "../src/models/User";
import { Employee } from "../src/models/Employee";
import { SalaryStructure } from "../src/models/SalaryStructure";
import { Attendance } from "../src/models/Attendance";
import { LeaveRequest } from "../src/models/LeaveRequest";
import { ShortLeaveRequest } from "../src/models/ShortLeaveRequest";
import { EmployeeDocument } from "../src/models/EmployeeDocument";
import { Payroll } from "../src/models/Payroll";
import { SalarySlip } from "../src/models/SalarySlip";
import { Announcement } from "../src/models/Announcement";
import { Notification } from "../src/models/Notification";
import { CompanySettings } from "../src/models/CompanySettings";
import { calculateMonthlyPayroll } from "../src/lib/payroll-engine";
import { getMonthDates, getWeekdayName } from "../src/lib/format";

const MONGODB_URI = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/hyperscript_hrms";

async function seed() {
  console.log("Connecting to MongoDB:", MONGODB_URI);
  await mongoose.connect(MONGODB_URI);

  // Idempotent guard — only clear & reseed if --reset is passed or empty
  const existingUsers = await User.countDocuments();
  const forceReset = process.argv.includes("--reset");
  if (existingUsers > 0 && !forceReset) {
    console.log("Database already seeded. Run with --reset to re-seed cleanly.");
    await mongoose.disconnect();
    return;
  }

  if (forceReset) {
    console.log("Clearing existing collections for clean dev seed...");
    await Promise.all([
      User.deleteMany({}),
      Employee.deleteMany({}),
      SalaryStructure.deleteMany({}),
      Attendance.deleteMany({}),
      LeaveRequest.deleteMany({}),
      ShortLeaveRequest.deleteMany({}),
      EmployeeDocument.deleteMany({}),
      Payroll.deleteMany({}),
      SalarySlip.deleteMany({}),
      Announcement.deleteMany({}),
      Notification.deleteMany({}),
      CompanySettings.deleteMany({}),
    ]);
  }

  const now = dayjs();
  const currentMonth = now.format("YYYY-MM");
  const prevMonth = now.subtract(1, "month").format("YYYY-MM");
  const year = now.year();

  // 1. Company Settings
  const settings = await CompanySettings.create({
    key: "default",
    companyName: "Hyperscript Solutions",
    legalName: "Hyperscript Solutions Pvt. Ltd.",
    address: "Tower B, 4th Floor, Tech Park Plaza, Sector 62, Noida, UP 201309",
    email: "hr@hyperscriptsolutions.com",
    phone: "+91 120 456 7890",
    website: "https://hyperscriptsolutions.com",
    gstOrCin: "U72900UP2022PTC168421",
    employeeIdPrefix: "HS",
    workingDays: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
    weeklyOffDays: ["Sunday"],
    shiftStart: "09:30",
    shiftEnd: "18:30",
    standardWorkHoursPerDay: 8,
    lateGraceMinutes: 15,
    earlyDepartureGraceMinutes: 15,
    halfDayThresholdMinutes: 240,
    holidays: [
      { date: `${year}-01-26`, name: "Republic Day", type: "public" },
      { date: `${year}-08-15`, name: "Independence Day", type: "public" },
      { date: `${year}-10-02`, name: "Gandhi Jayanti", type: "public" },
      { date: `${year}-12-25`, name: "Christmas Day", type: "public" },
    ],
    shortLeavePolicy: {
      monthlyLimit: 2,
      maxHoursPerLeave: 2,
      deductAfterLimit: true,
      deductionMode: "hourly",
      fixedDeductionAmount: 300,
    },
    leavePolicy: {
      annualCasualLeaves: 12,
      annualSickLeaves: 8,
      annualEmergencyLeaves: 4,
      paidLeaveTypes: ["casual", "sick", "emergency"],
    },
    payrollPolicy: {
      salaryDivisorMode: "working_days",
      halfDayDeductionFactor: 0.5,
      deductUnapprovedAbsents: true,
      treatUnmarkedAsAbsent: false,
      pfDefaultRate: 12,
      esiDefaultRate: 0.75,
      overtimeMultiplier: 1.5,
    },
  });

  // 2. Super Admin
  const adminHash = await bcrypt.hash("Admin@12345", 12);
  const adminUser = await User.create({
    email: "admin@hyperscriptsolutions.com",
    username: "admin",
    passwordHash: adminHash,
    role: "super_admin",
    fullName: "Prashant Verma",
    permissions: ["*"],
    isActive: true,
  });

  // 3. Employees
  const empHash = await bcrypt.hash("Employee@123", 12);
  const bdaySoon = now.add(5, "day").format("1997-MM-DD");
  const joinedThisMonth = now.startOf("month").add(1, "day").format("YYYY-MM-DD");

  const seedEmployees = [
    {
      employeeCode: "HS-0001",
      fullName: "Rahul Sharma",
      fatherName: "Rajesh Sharma",
      dateOfBirth: bdaySoon,
      gender: "male" as const,
      mobile: "9876543210",
      email: "rahul.sharma@hyperscriptsolutions.com",
      currentAddress: "Sector 18, Noida, UP",
      permanentAddress: "Jaipur, Rajasthan",
      emergencyContactName: "Sunita Sharma",
      emergencyContactPhone: "9876500001",
      bloodGroup: "O+",
      designation: "Full Stack Developer",
      department: "Engineering",
      joiningDate: "2024-03-10",
      employmentType: "full_time" as const,
      monthlyFixedSalary: 20000,
      basicSalary: 10000,
      hra: 5000,
      otherAllowances: 5000,
      incentives: 0,
      overtimeRate: 150,
      pfApplicable: false,
      esiApplicable: false,
      panNumber: "ABCDE1234F",
      bankAccountNumber: "50100234567890",
      bankIfsc: "HDFC0001234",
    },
    {
      employeeCode: "HS-0002",
      fullName: "Ananya Iyer",
      fatherName: "Ramesh Iyer",
      dateOfBirth: "1995-07-14",
      gender: "female" as const,
      mobile: "9811223344",
      email: "ananya.iyer@hyperscriptsolutions.com",
      currentAddress: "Indirapuram, Ghaziabad, UP",
      permanentAddress: "Chennai, Tamil Nadu",
      emergencyContactName: "Meera Iyer",
      emergencyContactPhone: "9811220000",
      bloodGroup: "A+",
      designation: "Senior UI/UX Designer",
      department: "Design & UX",
      joiningDate: "2023-08-01",
      employmentType: "full_time" as const,
      monthlyFixedSalary: 45000,
      basicSalary: 22500,
      hra: 11250,
      otherAllowances: 11250,
      incentives: 2000,
      overtimeRate: 250,
      pfApplicable: true,
      esiApplicable: false,
      panNumber: "FGHIJ5678K",
      bankAccountNumber: "50100998877665",
      bankIfsc: "ICIC0000912",
    },
    {
      employeeCode: "HS-0003",
      fullName: "Vikram Patel",
      fatherName: "Mahesh Patel",
      dateOfBirth: "1993-11-22",
      gender: "male" as const,
      mobile: "9820011223",
      email: "vikram.patel@hyperscriptsolutions.com",
      currentAddress: "Vaishali, Ghaziabad, UP",
      permanentAddress: "Ahmedabad, Gujarat",
      emergencyContactName: "Kiran Patel",
      emergencyContactPhone: "9820099887",
      bloodGroup: "B+",
      designation: "Sales Manager",
      department: "Sales & Growth",
      joiningDate: "2023-02-15",
      employmentType: "full_time" as const,
      monthlyFixedSalary: 52000,
      basicSalary: 26000,
      hra: 13000,
      otherAllowances: 13000,
      incentives: 5000,
      overtimeRate: 300,
      pfApplicable: true,
      esiApplicable: false,
      panNumber: "KLMNO9012P",
      bankAccountNumber: "50100776655443",
      bankIfsc: "SBIN0004321",
    },
    {
      employeeCode: "HS-0004",
      fullName: "Sneha Nair",
      fatherName: "Suresh Nair",
      dateOfBirth: "1998-04-09",
      gender: "female" as const,
      mobile: "9700112233",
      email: "sneha.nair@hyperscriptsolutions.com",
      currentAddress: "Sector 62, Noida, UP",
      permanentAddress: "Kochi, Kerala",
      emergencyContactName: "Lakshmi Nair",
      emergencyContactPhone: "9700998877",
      bloodGroup: "AB+",
      designation: "HR Executive",
      department: "Human Resources",
      joiningDate: "2024-09-01",
      employmentType: "full_time" as const,
      monthlyFixedSalary: 32000,
      basicSalary: 16000,
      hra: 8000,
      otherAllowances: 8000,
      incentives: 0,
      overtimeRate: 200,
      pfApplicable: false,
      esiApplicable: false,
      panNumber: "PQRST3456U",
      bankAccountNumber: "50100554433221",
      bankIfsc: "AXIS0000123",
    },
    {
      employeeCode: "HS-0005",
      fullName: "Arjun Mehta",
      fatherName: "Deepak Mehta",
      dateOfBirth: now.add(12, "day").format("1999-MM-DD"),
      gender: "male" as const,
      mobile: "9911002233",
      email: "arjun.mehta@hyperscriptsolutions.com",
      currentAddress: "Sector 50, Noida, UP",
      permanentAddress: "Chandigarh",
      emergencyContactName: "Neha Mehta",
      emergencyContactPhone: "9911009988",
      bloodGroup: "O-",
      designation: "Frontend Engineer",
      department: "Engineering",
      joiningDate: joinedThisMonth,
      employmentType: "probation" as const,
      monthlyFixedSalary: 28000,
      basicSalary: 14000,
      hra: 7000,
      otherAllowances: 7000,
      incentives: 0,
      overtimeRate: 180,
      pfApplicable: false,
      esiApplicable: false,
      panNumber: "UVWXY7890Z",
      bankAccountNumber: "50100112233445",
      bankIfsc: "KOTK0000456",
    },
  ];

  const createdEmps = [];
  for (const data of seedEmployees) {
    const emp = await Employee.create({
      ...data,
      status: "active",
      workLocation: "Noida HQ",
      workingDays: settings.workingDays,
      weeklyOffDays: settings.weeklyOffDays,
      shiftStart: "09:30",
      shiftEnd: "18:30",
      salaryEffectiveDate: data.joiningDate,
      salaryPaymentMethod: "bank_transfer",
      isActive: true,
    });
    const user = await User.create({
      email: data.email,
      username: data.employeeCode.toLowerCase(),
      passwordHash: empHash,
      role: "employee",
      fullName: data.fullName,
      employee: emp._id,
      isActive: true,
    });
    emp.user = user._id;
    await emp.save();

    await SalaryStructure.create({
      employee: emp._id,
      effectiveFrom: data.joiningDate,
      monthlyFixedSalary: data.monthlyFixedSalary,
      basicSalary: data.basicSalary,
      hra: data.hra,
      otherAllowances: data.otherAllowances,
      defaultIncentives: data.incentives,
      overtimeRatePerHour: data.overtimeRate,
      pfApplicable: data.pfApplicable,
      pfEmployeeRate: 12,
      esiApplicable: data.esiApplicable,
      esiEmployeeRate: 0.75,
      paymentMethod: "bank_transfer",
      notes: "Initial salary structure",
      isActive: true,
      createdBy: adminUser._id,
    });

    createdEmps.push(emp);
  }

  const rahul = createdEmps[0];
  const ananya = createdEmps[1];
  const vikram = createdEmps[2];

  // 4. Seed Previous Month Attendance + Leaves + Short Leaves + Finalized Payroll
  const prevDates = getMonthDates(prevMonth);
  for (const emp of createdEmps.slice(0, 4)) {
    let workDayCounter = 0;
    for (const d of prevDates) {
      const wd = getWeekdayName(d).toLowerCase();
      if (wd === "sunday") {
        await Attendance.create({
          employee: emp._id,
          date: d,
          month: prevMonth,
          status: "weekly_off",
          markedBy: adminUser._id,
        });
        continue;
      }
      workDayCounter += 1;
      if (emp.employeeCode === "HS-0001" && workDayCounter === 5) {
        await Attendance.create({
          employee: emp._id,
          date: d,
          month: prevMonth,
          status: "absent",
          remarks: "Uninformed absence",
          markedBy: adminUser._id,
        });
      } else if (emp.employeeCode === "HS-0001" && (workDayCounter === 10 || workDayCounter === 11)) {
        await Attendance.create({
          employee: emp._id,
          date: d,
          month: prevMonth,
          status: "approved_leave",
          remarks: "Approved casual leave (Paid)",
          markedBy: adminUser._id,
        });
      } else if (emp.employeeCode === "HS-0001" && workDayCounter === 15) {
        await Attendance.create({
          employee: emp._id,
          date: d,
          month: prevMonth,
          status: "approved_leave",
          remarks: "Approved unpaid leave",
          markedBy: adminUser._id,
        });
      } else if (emp.employeeCode === "HS-0002" && workDayCounter === 8) {
        await Attendance.create({
          employee: emp._id,
          date: d,
          month: prevMonth,
          status: "half_day",
          checkIn: "09:35",
          checkOut: "13:45",
          workingMinutes: 250,
          remarks: "Half day personal appointment",
          markedBy: adminUser._id,
        });
      } else {
        const isLate = workDayCounter % 9 === 0;
        await Attendance.create({
          employee: emp._id,
          date: d,
          month: prevMonth,
          status: "present",
          checkIn: isLate ? "10:05" : "09:28",
          checkOut: workDayCounter % 11 === 0 ? "20:00" : "18:35",
          workingMinutes: isLate ? 510 : workDayCounter % 11 === 0 ? 632 : 547,
          lateMinutes: isLate ? 35 : 0,
          overtimeMinutes: workDayCounter % 11 === 0 ? 90 : 0,
          markedBy: adminUser._id,
        });
      }
    }
  }

  // Create Rahul's prev month leaves (2 paid + 1 unpaid)
  const prevWorkDates = prevDates.filter((d) => getWeekdayName(d).toLowerCase() !== "sunday");
  await LeaveRequest.create({
    employee: rahul._id,
    leaveType: "casual",
    startDate: prevWorkDates[9],
    endDate: prevWorkDates[10],
    numberOfDays: 2,
    reason: "Family function",
    status: "approved",
    isPaid: true,
    reviewedBy: adminUser._id,
    reviewedByName: adminUser.fullName,
    reviewedAt: new Date(),
  });
  await LeaveRequest.create({
    employee: rahul._id,
    leaveType: "unpaid",
    startDate: prevWorkDates[14],
    endDate: prevWorkDates[14],
    numberOfDays: 1,
    reason: "Personal travel",
    status: "approved",
    isPaid: false,
    reviewedBy: adminUser._id,
    reviewedByName: adminUser.fullName,
    reviewedAt: new Date(),
  });

  // Pending Leave & Short Leave for current month
  await LeaveRequest.create({
    employee: ananya._id,
    leaveType: "sick",
    startDate: now.add(2, "day").format("YYYY-MM-DD"),
    endDate: now.add(3, "day").format("YYYY-MM-DD"),
    numberOfDays: 2,
    reason: "Medical checkup and recovery",
    status: "pending",
    isPaid: true,
  });

  await ShortLeaveRequest.create({
    employee: rahul._id,
    date: now.format("YYYY-MM-DD"),
    month: currentMonth,
    fromTime: "15:00",
    toTime: "17:00",
    durationMinutes: 120,
    reason: "Bank document verification",
    status: "pending",
    category: "within_allowance",
    deductionMinutes: 0,
  });

  // 3 approved short leaves for Vikram in prevMonth (3rd exceeds allowance!)
  await ShortLeaveRequest.create([
    {
      employee: vikram._id,
      date: prevWorkDates[2],
      month: prevMonth,
      fromTime: "11:00",
      toTime: "12:30",
      durationMinutes: 90,
      reason: "Passport office visit",
      status: "approved",
      category: "within_allowance",
      deductionMinutes: 0,
      reviewedBy: adminUser._id,
      reviewedByName: adminUser.fullName,
    },
    {
      employee: vikram._id,
      date: prevWorkDates[7],
      month: prevMonth,
      fromTime: "16:00",
      toTime: "17:30",
      durationMinutes: 90,
      reason: "Doctor consultation",
      status: "approved",
      category: "within_allowance",
      deductionMinutes: 0,
      reviewedBy: adminUser._id,
      reviewedByName: adminUser.fullName,
    },
    {
      employee: vikram._id,
      date: prevWorkDates[18],
      month: prevMonth,
      fromTime: "14:00",
      toTime: "16:00",
      durationMinutes: 120,
      reason: "Home repair urgent work",
      status: "approved",
      category: "exceeding_allowance",
      deductionMinutes: 120,
      reviewedBy: adminUser._id,
      reviewedByName: adminUser.fullName,
    },
  ]);

  // Current month attendance up to today
  const currDates = getMonthDates(currentMonth).filter((d) => d <= now.format("YYYY-MM-DD"));
  for (const emp of createdEmps) {
    for (const d of currDates) {
      if (d < emp.joiningDate) continue;
      const wd = getWeekdayName(d).toLowerCase();
      await Attendance.create({
        employee: emp._id,
        date: d,
        month: currentMonth,
        status: wd === "sunday" ? "weekly_off" : "present",
        checkIn: wd === "sunday" ? "" : "09:26",
        checkOut: wd === "sunday" ? "" : "18:32",
        workingMinutes: wd === "sunday" ? 0 : 546,
        markedBy: adminUser._id,
      });
    }
  }

  // Generate & finalize previous month payroll + locked salary slips
  for (const emp of createdEmps.slice(0, 4)) {
    const [att, lvs, sls, struct] = await Promise.all([
      Attendance.find({ employee: emp._id, month: prevMonth }).lean(),
      LeaveRequest.find({
        employee: emp._id,
        status: "approved",
        startDate: new RegExp(`^${prevMonth}-`),
      }).lean(),
      ShortLeaveRequest.find({ employee: emp._id, month: prevMonth }).lean(),
      SalaryStructure.findOne({ employee: emp._id }).lean(),
    ]);
    const calc = calculateMonthlyPayroll({
      month: prevMonth,
      employee: emp,
      salaryStructure: struct,
      settings,
      attendanceRecords: att,
      approvedLeaves: lvs,
      shortLeaves: sls,
    });
    const payroll = await Payroll.create({
      month: prevMonth,
      employee: emp._id,
      salaryStructure: struct?._id ?? null,
      status: "finalized",
      paymentStatus: "paid",
      paidAt: new Date(),
      lockedAt: new Date(),
      lockedBy: adminUser._id,
      lockedByName: adminUser.fullName,
      ...calc,
      generatedBy: adminUser._id,
    });

    await SalarySlip.create({
      payroll: payroll._id,
      employee: emp._id,
      month: prevMonth,
      slipNumber: `HS-${prevMonth.replace("-", "")}-${emp.employeeCode}`,
      snapshot: {
        company: {
          name: settings.legalName,
          address: settings.address,
          email: settings.email,
          phone: settings.phone,
          website: settings.website,
          gstOrCin: settings.gstOrCin,
        },
        employee: {
          employeeCode: emp.employeeCode,
          fullName: emp.fullName,
          designation: emp.designation,
          department: emp.department,
          joiningDate: emp.joiningDate,
          paymentMethod: emp.salaryPaymentMethod,
          bankAccountNumber: `XXXX${emp.bankAccountNumber?.slice(-4) || ""}`,
          panNumber: emp.panNumber || "",
        },
        metrics: { ...payroll.metrics },
        earnings: { ...payroll.earnings },
        deductions: { ...payroll.deductions },
        netSalary: payroll.netSalary,
        paymentStatus: "paid",
        adjustments: [],
      },
      generatedBy: adminUser._id,
      generatedByName: adminUser.fullName,
      generatedAt: new Date(),
      isVisibleToEmployee: true,
    });
  }

  // Sample private documents (stored outside public/)
  const storageDir = path.resolve(process.cwd(), "storage/private/HS-0001");
  await fs.mkdir(storageDir, { recursive: true });
  const offerContent = Buffer.from(
    "Hyperscript Solutions Pvt. Ltd. — Official Offer Letter\nEmployee: Rahul Sharma (HS-0001)\nDesignation: Full Stack Developer\nMonthly Fixed Salary: INR 20,000\n"
  );
  const offerKey = "HS-0001/sample-offer-letter.txt";
  await fs.writeFile(path.resolve(process.cwd(), "storage/private", offerKey), offerContent);

  await EmployeeDocument.create({
    employee: rahul._id,
    name: "Offer Letter - Full Stack Developer",
    category: "offer_letter",
    originalFileName: "HS-0001-Offer-Letter.txt",
    storageKey: offerKey,
    storageProvider: "local",
    mimeType: "text/plain",
    size: offerContent.length,
    uploadedBy: adminUser._id,
    uploadedByName: adminUser.fullName,
    status: "verified",
    allowEmployeeDownload: true,
    version: 1,
  });

  // Announcements
  await Announcement.create([
    {
      title: "Welcome to Hyperscript Solutions Custom HRMS",
      body: "Our new internal HRMS is live! View your daily attendance, monthly leave balances, official documents, and finalized PDF salary slips directly from your self-service dashboard.",
      category: "general",
      priority: "important",
      publishedBy: adminUser._id,
      publishedByName: adminUser.fullName,
    },
    {
      title: "Updated Short Leave Policy Reminder",
      body: "Employees are entitled to 2 approved short leaves per month (up to 2 hours each) without salary deduction. Additional short leaves will be adjusted in monthly payroll per company policy.",
      category: "policy",
      priority: "normal",
      publishedBy: adminUser._id,
      publishedByName: adminUser.fullName,
    },
  ]);

  // Notifications
  await Notification.create({
    recipientRole: "super_admin",
    type: "leave_requested",
    title: "Pending Leave Requests",
    message: "Ananya Iyer requested 2 days of Sick Leave awaiting approval.",
    link: "/admin/leaves",
  });
  await Notification.create({
    recipientUser: rahul.user,
    type: "salary_slip_generated",
    title: `Salary Slip Ready (${prevMonth})`,
    message: "Your finalized salary slip is available for download in My Salary.",
    link: "/employee/salary",
  });

  console.log("✅ Seed completed successfully!");
  console.log("   Super Admin: admin@hyperscriptsolutions.com / Admin@12345");
  console.log("   Employee:    rahul.sharma@hyperscriptsolutions.com / Employee@123");
  await mongoose.disconnect();
}

seed().catch((err) => {
  console.error("Seed error:", err);
  process.exit(1);
});
