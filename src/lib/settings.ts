import { connectDB } from "./db";
import { CompanySettings, type ICompanySettings } from "@/models/CompanySettings";
import { Employee } from "@/models/Employee";

export async function getCompanySettings(): Promise<ICompanySettings> {
  await connectDB();
  let settings = await CompanySettings.findOne({ key: "default" });
  if (!settings) {
    settings = await CompanySettings.create({ key: "default" });
  }
  return settings;
}

export async function generateNextEmployeeCode(): Promise<string> {
  await connectDB();
  const settings = await getCompanySettings();
  const prefix = (settings.employeeIdPrefix || "HS").toUpperCase().replace(/[^A-Z0-9]/g, "");

  const existing = await Employee.find({ employeeCode: new RegExp(`^${prefix}-\\d+$`) })
    .select("employeeCode")
    .lean();

  let maxNum = 0;
  for (const emp of existing) {
    const match = emp.employeeCode.match(/-(\d+)$/);
    if (match) {
      const n = Number(match[1]);
      if (n > maxNum) maxNum = n;
    }
  }

  return `${prefix}-${String(maxNum + 1).padStart(4, "0")}`;
}
