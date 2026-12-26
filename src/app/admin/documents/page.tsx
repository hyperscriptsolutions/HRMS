"use client";

import React, { useEffect, useState, useCallback } from "react";
import { Upload, Download, Trash2, FileText, Lock, Unlock, Loader2, Eye } from "lucide-react";
import { toast } from "sonner";
import { DocumentPreviewModal, type PreviewDocState } from "@/components/documents/DocumentPreviewModal";
import { PageHeader, LoadingState, EmptyState, ErrorBanner } from "@/components/ui/feedback";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, Label, SelectNative } from "@/components/ui/form-controls";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { apiFetch } from "@/lib/api-client";
import { DOCUMENT_CATEGORIES, DOCUMENT_CATEGORY_LABELS } from "@/lib/constants";
import { formatDisplayDate, formatFileSize } from "@/lib/format";

interface DocItem {
  _id: string;
  employee: { _id: string; fullName: string; employeeCode: string; department: string };
  name: string;
  category: string;
  originalFileName: string;
  mimeType: string;
  size: number;
  uploadedByName: string;
  allowEmployeeDownload: boolean;
  version: number;
  createdAt: string;
}

interface EmpOption {
  _id: string;
  fullName: string;
  employeeCode: string;
}

export default function AdminDocumentsPage() {
  const [docs, setDocs] = useState<DocItem[]>([]);
  const [employees, setEmployees] = useState<EmpOption[]>([]);
  const [filterEmp, setFilterEmp] = useState("all");
  const [filterCat, setFilterCat] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [open, setOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [employeeId, setEmployeeId] = useState("");
  const [name, setName] = useState("");
  const [category, setCategory] = useState("offer_letter");
  const [file, setFile] = useState<File | null>(null);
  const [allowDownload, setAllowDownload] = useState(true);
  const [previewDoc, setPreviewDoc] = useState<PreviewDocState | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const qs = new URLSearchParams();
      if (filterEmp !== "all") qs.set("employeeId", filterEmp);
      if (filterCat !== "all") qs.set("category", filterCat);
      const [docRes, empRes] = await Promise.all([
        apiFetch<DocItem[]>(`/api/documents?${qs.toString()}`),
        apiFetch<EmpOption[]>("/api/employees?limit=100"),
      ]);
      setDocs(docRes.data);
      setEmployees(empRes.data);
      if (!employeeId && empRes.data.length > 0) setEmployeeId(empRes.data[0]._id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load documents.");
    } finally {
      setLoading(false);
    }
  }, [filterEmp, filterCat, employeeId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file || !employeeId) {
      toast.error("Please select an employee and file.");
      return;
    }
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("employeeId", employeeId);
      fd.append("name", name || file.name);
      fd.append("category", category);
      fd.append("allowEmployeeDownload", String(allowDownload));
      await apiFetch("/api/documents", { method: "POST", body: fd });
      toast.success("Document uploaded to private vault.");
      setOpen(false);
      setFile(null);
      setName("");
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploading(false);
    }
  };

  const downloadSigned = async (id: string) => {
    try {
      const res = await apiFetch<{ url: string }>(`/api/documents/${id}/signed-url?mode=download`);
      window.open(res.data.url, "_blank", "noopener,noreferrer");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Download failed.");
    }
  };

  const viewSigned = async (doc: DocItem) => {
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
        canDownload: true,
        onDownload: () => downloadSigned(doc._id),
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Preview failed.");
    }
  };

  const togglePerm = async (d: DocItem) => {
    try {
      await apiFetch(`/api/documents/${d._id}`, {
        method: "PATCH",
        body: JSON.stringify({ allowEmployeeDownload: !d.allowEmployeeDownload }),
      });
      toast.success("Updated download permission.");
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed.");
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Delete this document?")) return;
    try {
      await apiFetch(`/api/documents/${id}`, { method: "DELETE" });
      toast.success("Document deleted.");
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed.");
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Employee Document Vault"
        description="Private cloud-ready storage with temporary HMAC-signed download URLs. Zero public URLs exposed."
        actions={
          <Button variant="primary" onClick={() => setOpen(true)}>
            <Upload className="h-4 w-4" /> Upload Document
          </Button>
        }
      />

      <Card className="p-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <Label htmlFor="df-emp">Filter by Employee</Label>
            <SelectNative
              id="df-emp"
              value={filterEmp}
              onChange={(e) => setFilterEmp(e.target.value)}
            >
              <option value="all">All Employees</option>
              {employees.map((e) => (
                <option key={e._id} value={e._id}>
                  {e.fullName} ({e.employeeCode})
                </option>
              ))}
            </SelectNative>
          </div>
          <div className="space-y-1">
            <Label htmlFor="df-cat">Filter by Category</Label>
            <SelectNative
              id="df-cat"
              value={filterCat}
              onChange={(e) => setFilterCat(e.target.value)}
            >
              <option value="all">All Categories</option>
              {DOCUMENT_CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </SelectNative>
          </div>
        </div>
      </Card>

      {loading ? (
        <LoadingState />
      ) : error ? (
        <ErrorBanner message={error} onRetry={load} />
      ) : docs.length === 0 ? (
        <EmptyState
          icon={<FileText className="h-6 w-6" />}
          title="No documents found"
          description="Upload Aadhaar, PAN, Offer Letters, Certificates, and other official documents securely."
        />
      ) : (
        <Card className="overflow-hidden">
          <div tabIndex={0} role="region" aria-label="Employee documents" className="hs-table-wrapper">
            <table className="min-w-[820px] text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-600">
                <tr>
                  <th className="border-b px-4 py-3">Document</th>
                  <th className="border-b px-4 py-3">Employee</th>
                  <th className="border-b px-4 py-3">Category</th>
                  <th className="border-b px-4 py-3">Size & Date</th>
                  <th className="border-b px-4 py-3">Employee Access</th>
                  <th className="border-b px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {docs.map((d) => (
                  <tr key={d._id} className="hover:bg-slate-50/70">
                    <th scope="row" className="px-4 py-3 font-normal bg-white">
                      <p className="font-semibold text-slate-900">
                        {d.name} <span className="text-xs font-normal text-slate-400">v{d.version}</span>
                      </p>
                      <p className="text-xs text-slate-500">{d.originalFileName}</p>
                    </th>
                    <td className="px-4 py-3 text-xs">
                      <p className="font-medium text-slate-800">{d.employee?.fullName}</p>
                      <p className="text-slate-500">{d.employee?.employeeCode}</p>
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant="navy">
                        {DOCUMENT_CATEGORY_LABELS[d.category] || d.category}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {formatFileSize(d.size)} • {formatDisplayDate(d.createdAt)}
                    </td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => togglePerm(d)}
                        className="cursor-pointer"
                      >
                        <Badge variant={d.allowEmployeeDownload ? "success" : "warning"}>
                          {d.allowEmployeeDownload ? (
                            <>
                              <Unlock className="h-3 w-3" /> Downloadable
                            </>
                          ) : (
                            <>
                              <Lock className="h-3 w-3" /> Restricted
                            </>
                          )}
                        </Badge>
                      </button>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex gap-1">
                        <Button size="sm" variant="primary" onClick={() => viewSigned(d)} title="View document">
                          <Eye className="h-3.5 w-3.5" /> View
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => downloadSigned(d._id)} title="Download document">
                          <Download className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-rose-600 hover:bg-rose-50"
                          onClick={() => handleDelete(d._id)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Upload Official Document</DialogTitle>
            <DialogDescription>Only Super Admin can upload, replace, or delete documents.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleUpload} className="space-y-4">
            <div className="space-y-1">
              <Label htmlFor="up-emp">Employee *</Label>
              <SelectNative
                id="up-emp"
                value={employeeId}
                onChange={(e) => setEmployeeId(e.target.value)}
                required
              >
                {employees.map((e) => (
                  <option key={e._id} value={e._id}>
                    {e.fullName} ({e.employeeCode})
                  </option>
                ))}
              </SelectNative>
            </div>
            <div className="space-y-1">
              <Label htmlFor="up-name">Document Name *</Label>
              <Input
                id="up-name"
                required
                placeholder="e.g., Signed Offer Letter"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="up-cat">Category</Label>
              <SelectNative id="up-cat" value={category} onChange={(e) => setCategory(e.target.value)}>
                {DOCUMENT_CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </SelectNative>
            </div>
            <div className="space-y-1">
              <Label htmlFor="up-file">File (max 10 MB) *</Label>
              <Input
                id="up-file"
                type="file"
                required
                onChange={(e) => setFile(e.target.files?.[0] || null)}
              />
            </div>
            <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={allowDownload}
                onChange={(e) => setAllowDownload(e.target.checked)}
                className="h-4 w-4 accent-sky-600"
              />
              Allow employee to download
            </label>
            <DialogFooter>
              <Button variant="outline" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={uploading}>
                {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                Upload
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <DocumentPreviewModal doc={previewDoc} onClose={() => setPreviewDoc(null)} />
    </div>
  );
}
