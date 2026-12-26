"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Users,
  CalendarCheck,
  CalendarOff,
  Clock,
  FileText,
  Wallet,
  ReceiptText,
  BarChart3,
  Megaphone,
  Settings,
  UserCircle,
  Bell,
  LogOut,
  Menu,
  X,
  CheckCheck,
} from "lucide-react";
import { toast } from "sonner";
import { BrandLogo } from "./BrandLogo";
import { cn, getInitials } from "@/lib/utils";
import { apiFetch } from "@/lib/api-client";
import type { SessionUser } from "@/lib/auth";

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
}

const ADMIN_NAV: NavItem[] = [
  { label: "Dashboard", href: "/admin", icon: LayoutDashboard },
  { label: "Employees", href: "/admin/employees", icon: Users },
  { label: "Attendance", href: "/admin/attendance", icon: CalendarCheck },
  { label: "Leave Management", href: "/admin/leaves", icon: CalendarOff },
  { label: "Short Leaves", href: "/admin/short-leaves", icon: Clock },
  { label: "Documents", href: "/admin/documents", icon: FileText },
  { label: "Salary & Payroll", href: "/admin/payroll", icon: Wallet },
  { label: "Salary Slips", href: "/admin/salary-slips", icon: ReceiptText },
  { label: "Reports", href: "/admin/reports", icon: BarChart3 },
  { label: "Announcements", href: "/admin/announcements", icon: Megaphone },
  { label: "Settings", href: "/admin/settings", icon: Settings },
];

const EMPLOYEE_NAV: NavItem[] = [
  { label: "My Dashboard", href: "/employee", icon: LayoutDashboard },
  { label: "My Profile", href: "/employee/profile", icon: UserCircle },
  { label: "My Attendance", href: "/employee/attendance", icon: CalendarCheck },
  { label: "My Documents", href: "/employee/documents", icon: FileText },
  { label: "My Leaves", href: "/employee/leaves", icon: CalendarOff },
  { label: "My Salary", href: "/employee/salary", icon: Wallet },
  { label: "Announcements", href: "/employee/announcements", icon: Megaphone },
];

interface NotificationItem {
  _id: string;
  title: string;
  message: string;
  link?: string;
  readByMe: boolean;
  createdAt: string;
}

export function AppShell({
  user,
  variant,
  children,
}: {
  user: SessionUser;
  variant: "admin" | "employee";
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const navItems = variant === "admin" ? ADMIN_NAV : EMPLOYEE_NAV;

  const loadNotifications = useCallback(async () => {
    try {
      const res = await apiFetch<{ items: NotificationItem[]; unreadCount: number }>(
        "/api/notifications"
      );
      setNotifications(res.data.items);
      setUnreadCount(res.data.unreadCount);
    } catch {
      // Silent fail for background badge poll
    }
  }, []);

  useEffect(() => {
    loadNotifications();
    const timer = setInterval(loadNotifications, 60_000);
    return () => clearInterval(timer);
  }, [loadNotifications]);

  const markAllRead = async () => {
    try {
      await apiFetch("/api/notifications/read", { method: "POST", body: JSON.stringify({}) });
      setNotifications((prev) => prev.map((n) => ({ ...n, readByMe: true })));
      setUnreadCount(0);
    } catch {
      toast.error("Failed to mark notifications as read");
    }
  };

  const handleLogout = async () => {
    try {
      await apiFetch("/api/auth/logout", { method: "POST" });
      router.push("/login");
      router.refresh();
    } catch {
      toast.error("Could not sign out. Please try again.");
    }
  };

  const isActive = (href: string) => {
    if (href === "/admin" || href === "/employee") return pathname === href;
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Mobile backdrop */}
      {sidebarOpen ? (
        <div
          className="fixed inset-0 z-40 bg-slate-950/50 lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      ) : null}

      {/* Sidebar */}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-64 flex-col bg-[#0B1E3D] text-slate-200 transition-transform duration-200 lg:sticky lg:top-0 lg:h-screen lg:translate-x-0",
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        )}
        aria-label="Primary navigation"
      >
        <div className="flex h-16 items-center justify-between border-b border-white/10 px-5">
          <Link href={variant === "admin" ? "/admin" : "/employee"} className="focus:outline-none">
            <BrandLogo dark />
          </Link>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white lg:hidden"
            aria-label="Close sidebar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="px-4 pt-4 pb-2">
          <div className="rounded-lg bg-white/5 px-3 py-2 text-[11px] font-medium uppercase tracking-wider text-sky-300 border border-white/10">
            {variant === "admin" ? "Super Admin Console" : "Employee Self-Service"}
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-2 space-y-0.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setSidebarOpen(false)}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                  active
                    ? "bg-sky-500/20 text-white border-l-2 border-sky-400"
                    : "text-slate-300 hover:bg-white/5 hover:text-white"
                )}
              >
                <Icon className={cn("h-4 w-4 shrink-0", active ? "text-sky-400" : "text-slate-400")} />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-white/10 p-3">
          <div className="flex items-center gap-3 rounded-lg bg-white/5 p-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-sky-500/20 text-xs font-bold text-sky-300 border border-sky-400/30">
              {getInitials(user.fullName)}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-white">{user.fullName}</p>
              <p className="truncate text-[11px] text-slate-400">
                {user.employeeCode || "Super Admin"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-xs font-medium text-slate-300 transition hover:bg-rose-500/15 hover:text-rose-200 hover:border-rose-400/30 cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main content area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-4 sm:px-6 backdrop-blur">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="hidden sm:block">
              <p className="text-xs font-medium text-slate-500">Hyperscript Solutions Pvt. Ltd.</p>
              <p className="text-sm font-semibold text-slate-900">
                {variant === "admin" ? "HR & Payroll Administration" : "Employee Portal"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Notifications dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((v) => !v)}
                aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ""}`}
                aria-expanded={notifOpen}
                className="relative flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition hover:bg-slate-50 hover:text-slate-900 cursor-pointer"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 ? (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-sky-600 px-1 text-[10px] font-bold text-white">
                    {unreadCount > 9 ? "9+" : unreadCount}
                  </span>
                ) : null}
              </button>

              {notifOpen ? (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setNotifOpen(false)}
                    aria-hidden="true"
                  />
                  <div className="absolute right-0 z-40 mt-2 w-80 sm:w-96 rounded-xl border border-slate-200 bg-white shadow-xl">
                    <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                      <h2 className="text-sm font-semibold text-slate-900">Notifications</h2>
                      {unreadCount > 0 ? (
                        <button
                          type="button"
                          onClick={markAllRead}
                          className="inline-flex items-center gap-1 text-xs font-medium text-sky-600 hover:text-sky-700 cursor-pointer"
                        >
                          <CheckCheck className="h-3.5 w-3.5" /> Mark all read
                        </button>
                      ) : null}
                    </div>
                    <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                      {notifications.length === 0 ? (
                        <p className="px-4 py-8 text-center text-xs text-slate-500">
                          No notifications yet.
                        </p>
                      ) : (
                        notifications.map((n) => (
                          <button
                            key={n._id}
                            type="button"
                            onClick={async () => {
                              if (!n.readByMe) {
                                await apiFetch("/api/notifications/read", {
                                  method: "POST",
                                  body: JSON.stringify({ notificationId: n._id }),
                                }).catch(() => {});
                                setNotifications((prev) =>
                                  prev.map((item) =>
                                    item._id === n._id ? { ...item, readByMe: true } : item
                                  )
                                );
                                setUnreadCount((c) => Math.max(0, c - 1));
                              }
                              setNotifOpen(false);
                              if (n.link) router.push(n.link);
                            }}
                            className={cn(
                              "w-full text-left px-4 py-3 transition hover:bg-slate-50 cursor-pointer",
                              !n.readByMe && "bg-sky-50/50"
                            )}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <p className="text-xs font-semibold text-slate-900">{n.title}</p>
                              {!n.readByMe ? (
                                <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-sky-500" />
                              ) : null}
                            </div>
                            <p className="mt-0.5 text-xs text-slate-600 line-clamp-2">{n.message}</p>
                            <p className="mt-1 text-[10px] text-slate-400">
                              {new Date(n.createdAt).toLocaleString("en-IN", {
                                day: "2-digit",
                                month: "short",
                                hour: "2-digit",
                                minute: "2-digit",
                              })}
                            </p>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                </>
              ) : null}
            </div>

            <div className="hidden md:flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5">
              <div className="h-2 w-2 rounded-full bg-emerald-500" />
              <span className="text-xs font-medium text-slate-700">{user.email}</span>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
