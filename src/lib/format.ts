import dayjs from "dayjs";
import utc from "dayjs/plugin/utc";
import timezone from "dayjs/plugin/timezone";
import customParseFormat from "dayjs/plugin/customParseFormat";

dayjs.extend(utc);
dayjs.extend(timezone);
dayjs.extend(customParseFormat);

export { dayjs };

export const COMPANY_TZ = "Asia/Kolkata";

export function todayISO(): string {
  return dayjs().tz(COMPANY_TZ).format("YYYY-MM-DD");
}

export function currentMonthISO(): string {
  return dayjs().tz(COMPANY_TZ).format("YYYY-MM");
}

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
    minimumFractionDigits: 2,
  }).format(Number.isFinite(amount) ? amount : 0);
}

export function formatCurrencyCompact(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Number.isFinite(amount) ? amount : 0);
}

export function roundMoney(amount: number): number {
  return Math.round((amount + Number.EPSILON) * 100) / 100;
}

export function parseTimeToMinutes(time?: string | null): number | null {
  if (!time) return null;
  const match = /^(\d{1,2}):(\d{2})$/.exec(time.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
  return hours * 60 + minutes;
}

export function formatMinutesAsDuration(totalMinutes?: number | null): string {
  if (!totalMinutes || totalMinutes <= 0) return "0h 0m";
  const hrs = Math.floor(totalMinutes / 60);
  const mins = Math.round(totalMinutes % 60);
  return `${hrs}h ${mins}m`;
}

export function formatDisplayDate(date?: string | Date | null): string {
  if (!date) return "—";
  return dayjs(date).format("DD MMM YYYY");
}

export function formatMonthLabel(month: string): string {
  return dayjs(`${month}-01`).format("MMMM YYYY");
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function getMonthDates(month: string): string[] {
  const start = dayjs(`${month}-01`);
  if (!start.isValid()) return [];
  const days = start.daysInMonth();
  const dates: string[] = [];
  for (let i = 1; i <= days; i++) {
    dates.push(start.date(i).format("YYYY-MM-DD"));
  }
  return dates;
}

export function getWeekdayName(dateStr: string): string {
  return dayjs(dateStr).format("dddd");
}

export function countDaysInclusive(startDate: string, endDate: string): number {
  const start = dayjs(startDate);
  const end = dayjs(endDate);
  if (!start.isValid() || !end.isValid() || end.isBefore(start, "day")) return 0;
  return end.diff(start, "day") + 1;
}
