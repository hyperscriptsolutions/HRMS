import mongoose, { Schema, Document, Model } from "mongoose";

export type DocumentCategory =
  | "aadhaar_card"
  | "pan_card"
  | "resume"
  | "educational_certificate"
  | "experience_certificate"
  | "offer_letter"
  | "appointment_letter"
  | "joining_letter"
  | "salary_slip"
  | "other";

export type DocumentStatus = "verified" | "pending_review" | "archived";

export interface IDocumentVersion {
  version: number;
  storageKey: string;
  originalFileName: string;
  mimeType: string;
  size: number;
  uploadedBy: mongoose.Types.ObjectId;
  uploadedAt: Date;
}

export interface IEmployeeDocument extends Document {
  employee: mongoose.Types.ObjectId;
  name: string;
  category: DocumentCategory;
  originalFileName: string;
  storageKey: string;
  storageProvider: "cloudinary" | "gridfs" | "local" | "s3";
  mimeType: string;
  size: number;
  uploadedBy: mongoose.Types.ObjectId;
  uploadedByName: string;
  status: DocumentStatus;
  allowEmployeeDownload: boolean;
  notes?: string;
  version: number;
  previousVersions: IDocumentVersion[];
  isDeleted: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const VersionSchema = new Schema<IDocumentVersion>(
  {
    version: { type: Number, required: true },
    storageKey: { type: String, required: true },
    originalFileName: { type: String, required: true },
    mimeType: { type: String, required: true },
    size: { type: Number, required: true },
    uploadedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    uploadedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const EmployeeDocumentSchema = new Schema<IEmployeeDocument>(
  {
    employee: { type: Schema.Types.ObjectId, ref: "Employee", required: true, index: true },
    name: { type: String, required: true, trim: true },
    category: {
      type: String,
      enum: [
        "aadhaar_card",
        "pan_card",
        "resume",
        "educational_certificate",
        "experience_certificate",
        "offer_letter",
        "appointment_letter",
        "joining_letter",
        "salary_slip",
        "other",
      ],
      required: true,
      index: true,
    },
    originalFileName: { type: String, required: true },
    storageKey: { type: String, required: true, unique: true },
    storageProvider: {
      type: String,
      enum: ["cloudinary", "gridfs", "local", "s3"],
      default: "cloudinary",
    },
    mimeType: { type: String, required: true },
    size: { type: Number, required: true, min: 0 },
    uploadedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    uploadedByName: { type: String, required: true },
    status: { type: String, enum: ["verified", "pending_review", "archived"], default: "verified" },
    allowEmployeeDownload: { type: Boolean, default: true },
    notes: { type: String, default: "" },
    version: { type: Number, default: 1 },
    previousVersions: { type: [VersionSchema], default: [] },
    isDeleted: { type: Boolean, default: false, index: true },
  },
  { timestamps: true }
);

EmployeeDocumentSchema.index({ employee: 1, category: 1, isDeleted: 1 });

export const EmployeeDocument: Model<IEmployeeDocument> =
  mongoose.models.EmployeeDocument ||
  mongoose.model<IEmployeeDocument>("EmployeeDocument", EmployeeDocumentSchema);
