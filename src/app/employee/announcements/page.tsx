"use client";

import React, { useEffect, useState } from "react";
import { Megaphone } from "lucide-react";
import { PageHeader, LoadingState, EmptyState, ErrorBanner } from "@/components/ui/feedback";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { apiFetch } from "@/lib/api-client";
import { formatDisplayDate } from "@/lib/format";

interface AnnouncementRow {
  _id: string;
  title: string;
  body: string;
  category: string;
  priority: string;
  publishedByName: string;
  publishedAt: string;
}

export default function EmployeeAnnouncementsPage() {
  const [items, setItems] = useState<AnnouncementRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      try {
        const res = await apiFetch<AnnouncementRow[]>("/api/announcements");
        setItems(res.data);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load announcements.");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Company Announcements"
        description="Official news, holiday schedules, and policy updates from Hyperscript Solutions."
      />

      {loading ? (
        <LoadingState />
      ) : error ? (
        <ErrorBanner message={error} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Megaphone className="h-6 w-6" />}
          title="No announcements yet"
          description="Check back soon for updates from HR."
        />
      ) : (
        <div className="grid gap-4">
          {items.map((a) => (
            <Card key={a._id}>
              <CardHeader>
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
                  Posted by {a.publishedByName} on {formatDisplayDate(a.publishedAt)}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-slate-700 whitespace-pre-line">{a.body}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
