import mongoose, { Schema, Document, Model } from "mongoose";

export type UserRole = "super_admin" | "employee";

export interface IUser extends Document {
  email: string;
  username?: string;
  passwordHash: string;
  adminSavedPasswordEnc?: string;
  role: UserRole;
  fullName: string;
  employee?: mongoose.Types.ObjectId | null;
  permissions: string[];
  isActive: boolean;
  mustChangePassword: boolean;
  lastLoginAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const UserSchema = new Schema<IUser>(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    username: { type: String, unique: true, sparse: true, lowercase: true, trim: true, index: true },
    passwordHash: { type: String, required: true, select: false },
    adminSavedPasswordEnc: { type: String, default: "", select: false },
    role: { type: String, enum: ["super_admin", "employee"], default: "employee", index: true },
    fullName: { type: String, required: true, trim: true },
    employee: { type: Schema.Types.ObjectId, ref: "Employee", default: null, index: true },
    permissions: { type: [String], default: [] },
    isActive: { type: Boolean, default: true, index: true },
    mustChangePassword: { type: Boolean, default: false },
    lastLoginAt: { type: Date, default: null },
  },
  { timestamps: true }
);

export const User: Model<IUser> = mongoose.models.User || mongoose.model<IUser>("User", UserSchema);
