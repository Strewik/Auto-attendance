import { Schema, model, Types, Document } from "mongoose";

export type AttendanceStatus = "present" | "absent" | "late" | "excused";

export interface AttendanceRecordDocument extends Document<Types.ObjectId> {
  sheet: Types.ObjectId;
  member: Types.ObjectId;
  status: AttendanceStatus;
  checkInAt?: Date | null;
  notes?: string | null;
  updatedBy?: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const AttendanceRecordSchema = new Schema<AttendanceRecordDocument>(
  {
    sheet: { type: Schema.Types.ObjectId, ref: "Sheet", required: true, index: true },
    member: { type: Schema.Types.ObjectId, ref: "Member", required: true, index: true },
    status: {
      type: String,
      enum: ["present", "absent", "late", "excused"],
      default: "absent",
      index: true,
    },
    checkInAt: { type: Date, default: null },
    notes: { type: String, default: null },
    updatedBy: { type: String, default: null },
  },
  { timestamps: true }
);

AttendanceRecordSchema.index({ sheet: 1, member: 1 }, { unique: true });
AttendanceRecordSchema.index({ member: 1, sheet: 1 });

export const AttendanceRecord = model<AttendanceRecordDocument>(
  "AttendanceRecord",
  AttendanceRecordSchema
);

