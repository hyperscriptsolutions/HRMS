"use client";

import React, { useEffect, useState, useCallback } from "react";
import { Plus, Trash2, Megaphone, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { PageHeader, LoadingState, EmptyState, ErrorBanner } from "@/components/ui/feedback";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, Label, SelectNative, Textarea } from "@/components/ui/form-controls";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { apiFetch } from "@/lib/api-client";
import { formatDisplayDate } from "@/lib/format";

interface AnnouncementRow {
  _id: string;
  title: string;
  body: string;
  category: string;
  priority: "normal" | "important" | "urgent";
  publishedByName: string;
  publishedAt: string;
  isActive: boolean;
}

export default function AdminAnnouncementsPage() {
  const [items, setItems] = useState<AnnouncementRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    title: "",
    body: "",
    category: "general",
    priority: "normal",
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await apiFetch<AnnouncementRow[]>("/api/announcements");
      setItems(res.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load announcements.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch("/api/announcements", { method: "POST", body: JSON.stringify(form) });
      toast.success("Announcement published and employees notified.");
      setOpen(false);
      setForm({ title: "", body: "", category: "general", priority: "normal" });
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not publish.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Delete this announcement?")) return;
    try {
      await apiFetch(`/api/announcements/${id}`, { method: "DELETE" });
      toast.success("Announcement removed.");
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Delete failed.");
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Company Announcements"
        description="Broadcast company news, holidays, and policy updates to all employees."
        actions={
          <Button variant="primary" onClick={() => setOpen(true)}>
            <Plus className="h-4 w-4" /> New Announcement
          </Button>
        }
      />

      {loading ? (
        <LoadingState />
      ) : error ? (
        <ErrorBanner message={error} onRetry={load} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Megaphone className="h-6 w-6" />}
          title="No announcements yet"
          description="Publish your first company announcement to notify your team."
        />
      ) : (
        <div className="grid gap-4">
          {items.map((a) => (
            <Card key={a._id}>
              <CardHeader className="flex-row items-start justify-between gap-4 space-y-0">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <CardTitle>{a.title}</CardTitle>
                    <Badge
                      variant={
                        a.priority === "urgent" ? "danger" : a.priority === "important" ? "warning" : "cyan"
                      }
                    >
                      {a.priority}
                    </Badge>
                    <Badge variant="default">{a.category}</Badge>
                  </div>
                  <CardDescription>
                    Published by {a.publishedByName} on {formatDisplayDate(a.publishedAt)}
                  </CardDescription>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  className="text-rose-600 hover:bg-rose-50"
                  onClick={() => handleDelete(a._id)}
                  aria-label={`Delete ${a.title}`}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-slate-700 whitespace-pre-line">{a.body}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Publish Company Announcement</DialogTitle>
            <DialogDescription>All employees will receive an in-app notification.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handlePublish} className="space-y-4">
            <div className="space-y-1">
              <Label htmlFor="an-title">Title *</Label>
              <Input
                id="an-title"
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="an-cat">Category</Label>
                <SelectNative
                  id="an-cat"
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                >
                  <option value="general">General</option>
                  <option value="policy">Policy</option>
                  <option value="holiday">Holiday</option>
                  <option value="event">Event</option>
                  <option value="payroll">Payroll</option>
                  <option value="urgent">Urgent</option>
                </SelectNative>
              </div>
              <div className="space-y-1">
                <Label htmlFor="an-pri">Priority</Label>
                <SelectNative
                  id="an-pri"
                  value={form.priority}
                  onChange={(e) => setForm({ ...form, priority: e.target.value })}
                >
                  <option value="normal">Normal</option>
                  <option value="important">Important</option>
                  <option value="urgent">Urgent</option>
                </SelectNative>
              </div>
            </div>
            <div className="space-y-1">
              <Label htmlFor="an-body">Message *</Label>
              <Textarea
                id="an-body"
                required
                rows={5}
                value={form.body}
                onChange={(e) => setForm({ ...form, body: e.target.value })}
              />
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={saving}>
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                Publish
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
