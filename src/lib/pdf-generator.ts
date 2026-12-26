import PDFDocument from "pdfkit";
import { formatMonthLabel } from "./format";
import type { ISalarySlip } from "@/models/SalarySlip";

function inr(n: number | undefined): string {
  const value = Number.isFinite(n) ? Number(n) : 0;
  return `INR ${value.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function generateSalarySlipPDF(slip: ISalarySlip): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", margin: 40 });
    const chunks: Buffer[] = [];
    doc.on("data", (c) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const { company, employee, metrics, earnings, deductions, netSalary, paymentStatus, adjustments } =
      slip.snapshot;

    const navy = "#0B1E3D";
    const cyan = "#0284C7";
    const slate = "#475569";
    const lightBg = "#F1F5F9";
    const border = "#CBD5E1";

    // Header Band
    doc.rect(0, 0, doc.page.width, 108).fill(navy);
    doc.rect(0, 108, doc.page.width, 5).fill(cyan);

    // Logo Mark
    doc.roundedRect(40, 26, 44, 44, 8).fill(cyan);
    doc.fillColor("#FFFFFF").font("Helvetica-Bold").fontSize(18).text("HS", 40, 39, {
      width: 44,
      align: "center",
    });

    // Company Info
    doc
      .fillColor("#FFFFFF")
      .font("Helvetica-Bold")
      .fontSize(18)
      .text(company.name || "Hyperscript Solutions Pvt. Ltd.", 96, 26);
    doc
      .fillColor("#CBD5E1")
      .font("Helvetica")
      .fontSize(9)
      .text(company.address || "", 96, 49, { width: 320 });
    doc
      .fillColor("#94A3B8")
      .fontSize(8.5)
      .text(
        `${company.email || ""}  |  ${company.phone || ""}  |  CIN: ${company.gstOrCin || "N/A"}`,
        96,
        66,
        { width: 340 }
      );

    // Slip Badge
    doc
      .fillColor("#38BDF8")
      .font("Helvetica-Bold")
      .fontSize(11)
      .text("SALARY SLIP", 410, 30, { width: 145, align: "right" });
    doc
      .fillColor("#FFFFFF")
      .font("Helvetica-Bold")
      .fontSize(12)
      .text(formatMonthLabel(slip.month), 410, 46, { width: 145, align: "right" });
    doc
      .fillColor("#CBD5E1")
      .font("Helvetica")
      .fontSize(8.5)
      .text(`Slip #: ${slip.slipNumber}`, 410, 66, { width: 145, align: "right" });

    let y = 132;

    // Employee Info Box
    doc.roundedRect(40, y, 515, 92, 6).fillAndStroke(lightBg, border);
    doc.fillColor(navy).font("Helvetica-Bold").fontSize(10).text("EMPLOYEE DETAILS", 52, y + 10);

    const leftPairs: Array<[string, string]> = [
      ["Employee Name", employee.fullName],
      ["Employee ID", employee.employeeCode],
      ["Designation", employee.designation],
      ["Department", employee.department],
    ];
    const rightPairs: Array<[string, string]> = [
      ["Date of Joining", employee.joiningDate],
      ["Payment Method", String(employee.paymentMethod || "bank_transfer").replace("_", " ").toUpperCase()],
      ["PAN Number", employee.panNumber || "—"],
      ["Payment Status", String(paymentStatus || "pending").toUpperCase()],
    ];

    leftPairs.forEach(([label, val], idx) => {
      const rowY = y + 29 + idx * 15;
      doc.fillColor(slate).font("Helvetica").fontSize(8.5).text(`${label}:`, 52, rowY, { width: 92 });
      doc.fillColor(navy).font("Helvetica-Bold").fontSize(8.5).text(val || "—", 145, rowY, { width: 140 });
    });
    rightPairs.forEach(([label, val], idx) => {
      const rowY = y + 29 + idx * 15;
      doc.fillColor(slate).font("Helvetica").fontSize(8.5).text(`${label}:`, 305, rowY, { width: 92 });
      doc.fillColor(navy).font("Helvetica-Bold").fontSize(8.5).text(val || "—", 400, rowY, { width: 145 });
    });

    y += 108;

    // Attendance Metrics Strip
    doc.roundedRect(40, y, 515, 52, 6).fillAndStroke("#FFFFFF", border);
    const statItems = [
      { label: "Working Days", value: String(metrics.scheduledWorkingDays ?? 0) },
      { label: "Present Days", value: String(metrics.presentDays ?? 0) },
      { label: "Half Days", value: String(metrics.halfDays ?? 0) },
      { label: "Paid Leave", value: String(metrics.paidLeaveDays ?? 0) },
      { label: "Unpaid Leave", value: String(metrics.unpaidLeaveDays ?? 0) },
      { label: "Absent", value: String(metrics.absentDays ?? 0) },
      { label: "Payable Days", value: String(metrics.payableDays ?? 0) },
    ];
    const colW = 515 / statItems.length;
    statItems.forEach((st, i) => {
      const x = 40 + i * colW;
      if (i > 0) {
        doc.moveTo(x, y + 8).lineTo(x, y + 44).stroke(border);
      }
      doc
        .fillColor(slate)
        .font("Helvetica")
        .fontSize(7.5)
        .text(st.label, x, y + 11, { width: colW, align: "center" });
      doc
        .fillColor(navy)
        .font("Helvetica-Bold")
        .fontSize(12)
        .text(st.value, x, y + 26, { width: colW, align: "center" });
    });

    y += 70;

    // Earnings & Deductions Table
    const tableW = 250;
    const earnX = 40;
    const dedX = 305;

    // Headers
    doc.rect(earnX, y, tableW, 24).fill(navy);
    doc.fillColor("#FFFFFF").font("Helvetica-Bold").fontSize(9).text("EARNINGS", earnX + 10, y + 7);
    doc.text("AMOUNT", earnX + 140, y + 7, { width: 100, align: "right" });

    doc.rect(dedX, y, tableW, 24).fill(navy);
    doc.fillColor("#FFFFFF").font("Helvetica-Bold").fontSize(9).text("DEDUCTIONS", dedX + 10, y + 7);
    doc.text("AMOUNT", dedX + 140, y + 7, { width: 100, align: "right" });

    y += 24;

    const hasBreakdown = (earnings.hra ?? 0) > 0 || (earnings.otherAllowances ?? 0) > 0;
    const earningRows: Array<[string, number]> = hasBreakdown
      ? [
          ["Basic Salary", earnings.basicSalary ?? 0],
          ["House Rent Allowance (HRA)", earnings.hra ?? 0],
          ["Other Allowances", earnings.otherAllowances ?? 0],
          ["Incentives", earnings.incentives ?? 0],
          ["Overtime Pay", earnings.overtime ?? 0],
          ["Bonus", earnings.bonus ?? 0],
        ]
      : [
          ["Monthly Fixed Salary", earnings.basicSalary ?? 0],
          ...((earnings.incentives ?? 0) > 0 ? [["Incentives", earnings.incentives] as [string, number]] : []),
          ...((earnings.overtime ?? 0) > 0 ? [["Overtime Pay", earnings.overtime] as [string, number]] : []),
          ...((earnings.bonus ?? 0) > 0 ? [["Bonus", earnings.bonus] as [string, number]] : []),
        ];
    if ((earnings.adjustmentAdditions ?? 0) > 0) {
      earningRows.push(["Authorized Adjustments (+)", earnings.adjustmentAdditions]);
    }

    const deductionRows: Array<[string, number]> = [
      ["Unpaid Leave Deduction", deductions.unpaidLeaveDeduction ?? 0],
      ["Absent Deduction", deductions.absentDeduction ?? 0],
      ["Half Day Deduction", deductions.halfDayDeduction ?? 0],
      ["Short Leave Deduction", deductions.shortLeaveDeduction ?? 0],
      ["Provident Fund (PF)", deductions.pfDeduction ?? 0],
      ["ESI Deduction", deductions.esiDeduction ?? 0],
      ["Other Deductions", deductions.otherDeductions ?? 0],
    ];
    if ((deductions.adjustmentDeductions ?? 0) > 0) {
      deductionRows.push(["Authorized Adjustments (-)", deductions.adjustmentDeductions]);
    }

    const rowCount = Math.max(earningRows.length, deductionRows.length);
    for (let i = 0; i < rowCount; i++) {
      const rowY = y + i * 20;
      const bg = i % 2 === 1 ? "#F8FAFC" : "#FFFFFF";
      doc.rect(earnX, rowY, tableW, 20).fillAndStroke(bg, "#E2E8F0");
      doc.rect(dedX, rowY, tableW, 20).fillAndStroke(bg, "#E2E8F0");

      if (earningRows[i]) {
        doc.fillColor(slate).font("Helvetica").fontSize(8.5).text(earningRows[i][0], earnX + 8, rowY + 6, { width: 145 });
        doc.fillColor(navy).font("Helvetica-Bold").fontSize(8.5).text(inr(earningRows[i][1]), earnX + 140, rowY + 6, {
          width: 102,
          align: "right",
        });
      }
      if (deductionRows[i]) {
        doc.fillColor(slate).font("Helvetica").fontSize(8.5).text(deductionRows[i][0], dedX + 8, rowY + 6, { width: 145 });
        doc.fillColor("#BE123C").font("Helvetica-Bold").fontSize(8.5).text(inr(deductionRows[i][1]), dedX + 140, rowY + 6, {
          width: 102,
          align: "right",
        });
      }
    }

    y += rowCount * 20;

    // Totals Row
    doc.rect(earnX, y, tableW, 26).fill("#E0F2FE");
    doc.fillColor(navy).font("Helvetica-Bold").fontSize(9).text("Gross Salary", earnX + 8, y + 8);
    doc.text(inr(earnings.grossSalary ?? 0), earnX + 130, y + 8, { width: 112, align: "right" });

    doc.rect(dedX, y, tableW, 26).fill("#FFE4E6");
    doc.fillColor("#881337").font("Helvetica-Bold").fontSize(9).text("Total Deductions", dedX + 8, y + 8);
    doc.text(inr(deductions.totalDeductions ?? 0), dedX + 130, y + 8, { width: 112, align: "right" });

    y += 42;

    // Net Payable Highlight Box
    doc.roundedRect(40, y, 515, 58, 8).fill(navy);
    doc.rect(40, y, 6, 58).fill(cyan);
    doc
      .fillColor("#94A3B8")
      .font("Helvetica-Bold")
      .fontSize(9)
      .text("NET PAYABLE SALARY", 58, y + 12);
    doc
      .fillColor("#FFFFFF")
      .font("Helvetica-Bold")
      .fontSize(22)
      .text(inr(netSalary), 58, y + 26);

    doc
      .fillColor("#38BDF8")
      .font("Helvetica-Bold")
      .fontSize(9)
      .text(`Daily Rate: ${inr(metrics.dailySalary ?? 0)}`, 360, y + 16, { width: 180, align: "right" });
    doc
      .fillColor("#CBD5E1")
      .font("Helvetica")
      .fontSize(8.5)
      .text(`Divisor: ${metrics.salaryDivisor ?? 0} days | Excess SL: ${metrics.excessShortLeaveMinutes ?? 0}m`, 340, y + 34, {
        width: 200,
        align: "right",
      });

    y += 74;

    // Adjustments audit notes if present
    if (adjustments && adjustments.length > 0) {
      doc.fillColor(navy).font("Helvetica-Bold").fontSize(9).text("AUTHORIZED POST-FINALIZATION ADJUSTMENTS", 40, y);
      y += 14;
      adjustments.slice(0, 5).forEach((adj) => {
        doc
          .fillColor(slate)
          .font("Helvetica")
          .fontSize(8)
          .text(
            `• [${adj.type.toUpperCase()}] ${adj.label}: ${inr(adj.amount)} — ${adj.reason}`,
            44,
            y,
            { width: 510 }
          );
        y += 13;
      });
      y += 6;
    }

    // Footer
    const footerY = doc.page.height - 68;
    doc.moveTo(40, footerY).lineTo(555, footerY).stroke(border);
    doc
      .fillColor(slate)
      .font("Helvetica")
      .fontSize(7.5)
      .text(
        "This is a computer-generated salary slip issued by Hyperscript Solutions Pvt. Ltd. and does not require a physical signature.",
        40,
        footerY + 10,
        { width: 515, align: "center" }
      );
    doc
      .fillColor("#94A3B8")
      .fontSize(7)
      .text(`Generated on ${new Date(slip.generatedAt).toISOString().slice(0, 10)} | Locked Payroll Snapshot`, 40, footerY + 24, {
        width: 515,
        align: "center",
      });

    doc.end();
  });
}

export function generateTableReportPDF(params: {
  title: string;
  subtitle?: string;
  columns: Array<{ header: string; key: string; width?: number }>;
  rows: Array<Record<string, unknown>>;
}): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", layout: "landscape", margin: 32 });
    const chunks: Buffer[] = [];
    doc.on("data", (c) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const navy = "#0B1E3D";
    const cyan = "#0284C7";
    const pageW = doc.page.width - 64;

    doc.rect(0, 0, doc.page.width, 64).fill(navy);
    doc.rect(0, 64, doc.page.width, 3).fill(cyan);
    doc.fillColor("#FFFFFF").font("Helvetica-Bold").fontSize(15).text(params.title, 32, 18);
    doc
      .fillColor("#CBD5E1")
      .font("Helvetica")
      .fontSize(9)
      .text(
        params.subtitle || `Hyperscript Solutions Pvt. Ltd. • Generated ${new Date().toISOString().slice(0, 10)}`,
        32,
        40
      );

    let y = 84;
    const cols = params.columns;
    const colWidth = pageW / Math.max(cols.length, 1);

    const drawHeader = () => {
      doc.rect(32, y, pageW, 22).fill(navy);
      cols.forEach((col, i) => {
        doc
          .fillColor("#FFFFFF")
          .font("Helvetica-Bold")
          .fontSize(7.5)
          .text(col.header, 36 + i * colWidth, y + 7, {
            width: colWidth - 6,
            ellipsis: true,
          });
      });
      y += 22;
    };

    drawHeader();

    params.rows.forEach((row, rIdx) => {
      if (y > doc.page.height - 50) {
        doc.addPage({ size: "A4", layout: "landscape", margin: 32 });
        y = 36;
        drawHeader();
      }
      const bg = rIdx % 2 === 1 ? "#F8FAFC" : "#FFFFFF";
      doc.rect(32, y, pageW, 18).fillAndStroke(bg, "#E2E8F0");
      cols.forEach((col, i) => {
        const val = row[col.key] ?? "";
        doc
          .fillColor("#1E293B")
          .font("Helvetica")
          .fontSize(7.2)
          .text(String(val), 36 + i * colWidth, y + 5, {
            width: colWidth - 6,
            ellipsis: true,
          });
      });
      y += 18;
    });

    if (params.rows.length === 0) {
      doc.fillColor("#64748B").font("Helvetica").fontSize(10).text("No records found for this report.", 32, y + 18);
    }

    doc.end();
  });
}
