"use client";

import React, { useEffect, useState } from "react";
import { Download, FileText, Lock, ShieldCheck, Eye } from "lucide-react";
import { toast } from "sonner";
import { PageHeader, LoadingState, EmptyState, ErrorBanner } from "@/components/ui/feedback";
import { DocumentPreviewModal, type PreviewDocState } from "@/components/documents/DocumentPreviewModal";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { apiFetch } from "@/lib/api-client";
import { DOCUMENT_CATEGORY_LABELS } from "@/lib/constants";
import { formatDisplayDate, formatFileSize } from "@/lib/format";

interface DocRow {
  _id: string;
  name: string;
  category: string;
  originalFileName: string;
  mimeType: string;
  size: number;
  allowEmployeeDownload: boolean;
  uploadedByName: string;
  createdAt: string;
}

export default function EmployeeDocumentsPage() {
  const [docs, setDocs] = useState<DocRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [previewDoc, setPreviewDoc] = useState<PreviewDocState | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const res = await apiFetch<DocRow[]>("/api/documents");
        setDocs(res.data);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load documents.");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const download = async (docId: string) => {
    try {
      const res = await apiFetch<{ url: string }>(`/api/documents/${docId}/signed-url?mode=download`);
      window.open(res.data.url, "_blank", "noopener,noreferrer");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Download restricted.");
    }
  };

  const viewDoc = async (doc: DocRow) => {
    try {
      const res = await apiFetch<{ url: string; mimeType: string; originalFileName: string }>(
        `/api/documents/${doc._id}/signed-url?mode=view`
      );
      setPreviewDoc({
        id: doc._id,
        name: doc.name,
        originalFileName: res.data.originalFileName || doc.originalFileName,
        mimeType: res.data.mimeType || doc.mimeType,
        viewUrl: res.data.url,
        canDownload: doc.allowEmployeeDownload,
        onDownload: doc.allowEmployeeDownload ? () => download(doc._id) : undefined,
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not open document preview.");
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Documents"
        description="Official documents uploaded by HR. Downloads use temporary authenticated signed links."
        actions={
          <Badge variant="cyan">
            <ShieldCheck className="h-3.5 w-3.5" /> Private Vault
          </Badge>
        }
      />

      {loading ? (
        <LoadingState />
      ) : error ? (
        <ErrorBanner message={error} />
      ) : docs.length === 0 ? (
        <EmptyState
          icon={<FileText className="h-6 w-6" />}
          title="No documents available"
          description="Official documents uploaded by HR will appear here."
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {docs.map((d) => (
            <Card key={d._id} className="p-5 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-semibold text-slate-900">{d.name}</h3>
                  <Badge variant="navy">{DOCUMENT_CATEGORY_LABELS[d.category] || d.category}</Badge>
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  {d.originalFileName} • {formatFileSize(d.size)}
                </p>
                <p className="mt-0.5 text-xs text-slate-400">
                  Uploaded {formatDisplayDate(d.createdAt)} by {d.uploadedByName}
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
                <Button variant="primary" size="sm" onClick={() => viewDoc(d)}>
                  <Eye className="h-3.5 w-3.5" /> View
                </Button>
                {d.allowEmployeeDownload ? (
                  <Button variant="outline" size="sm" onClick={() => download(d._id)}>
                    <Download className="h-3.5 w-3.5" /> Download
                  </Button>
                ) : (
                  <Badge variant="warning">
                    <Lock className="h-3 w-3" /> View Only
                  </Badge>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      <DocumentPreviewModal doc={previewDoc} onClose={() => setPreviewDoc(null)} />
    </div>
  );
}
