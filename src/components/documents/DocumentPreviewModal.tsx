"use client";

import React, { useState, useEffect } from "react";
import { Download, FileText, ExternalLink, Lock, AlertCircle } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

export interface PreviewDocState {
  id: string;
  name: string;
  originalFileName: string;
  mimeType: string;
  viewUrl: string;
  canDownload: boolean;
  onDownload?: () => void;
}

export function DocumentPreviewModal({
  doc,
  onClose,
}: {
  doc: PreviewDocState | null;
  onClose: () => void;
}) {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [doc?.id, doc?.viewUrl]);

  if (!doc) return null;

  const isImage = doc.mimeType.startsWith("image/");
  const isPdf = doc.mimeType === "application/pdf";
  const isText = doc.mimeType === "text/plain";
  const canPreviewInline = isImage || isPdf || isText;

  return (
    <Dialog open={Boolean(doc)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-4xl w-[calc(100%-2rem)]">
        <DialogHeader>
          <div className="flex flex-wrap items-center gap-2 pr-6">
            <DialogTitle className="truncate">{doc.name}</DialogTitle>
            {!doc.canDownload ? (
              <Badge variant="warning">
                <Lock className="h-3 w-3" /> View Only
              </Badge>
            ) : null}
          </div>
          <DialogDescription className="truncate">
            {doc.originalFileName} • Temporary authenticated preview link (expires in 5 min)
          </DialogDescription>
        </DialogHeader>

        <div className="rounded-xl border border-slate-200 bg-slate-100 overflow-hidden min-h-[360px] flex items-center justify-center">
          {isImage ? (
            imgError ? (
              <div className="p-8 text-center space-y-2 max-w-md">
                <AlertCircle className="h-10 w-10 text-amber-600 mx-auto" />
                <p className="text-sm font-semibold text-slate-900">
                  File could not be loaded
                </p>
                <p className="text-xs text-slate-600">
                  If this document was uploaded before persistent cloud storage was enabled, the
                  original file is no longer on the server. Please ask HR to re-upload it once from{" "}
                  <strong>Admin → Documents</strong>.
                </p>
              </div>
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={doc.viewUrl}
                alt={doc.name}
                onError={() => setImgError(true)}
                className="max-h-[65vh] w-auto object-contain"
              />
            )
          ) : isPdf || isText ? (
            <iframe
              src={doc.viewUrl}
              title={doc.name}
              className="w-full h-[65vh] bg-white border-0"
            />
          ) : (
            <div className="p-8 text-center space-y-3">
              <FileText className="h-12 w-12 text-slate-400 mx-auto" />
              <p className="text-sm font-medium text-slate-800">
                Inline preview is not available for this file format ({doc.mimeType}).
              </p>
              <p className="text-xs text-slate-500">
                {doc.canDownload
                  ? "Use the download button below to open it locally."
                  : "Download access is currently restricted by HR."}
              </p>
            </div>
          )}
        </div>

        <DialogFooter>
          {canPreviewInline ? (
            <a
              href={doc.viewUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <ExternalLink className="h-3.5 w-3.5" /> Open in Tab
            </a>
          ) : null}
          {doc.canDownload && doc.onDownload ? (
            <Button variant="primary" size="sm" onClick={doc.onDownload}>
              <Download className="h-3.5 w-3.5" /> Download
            </Button>
          ) : null}
          <Button variant="outline" size="sm" onClick={onClose}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
