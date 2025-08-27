import { Schema, model, Types, Document } from "mongoose";

export interface SheetDocument extends Document<Types.ObjectId> {
  title?: string | null;
  group?: Types.ObjectId | null;
  scheduledFor: Date;
  createdBy?: string | null;
  locked: boolean;
  tags: string[];
  notes?: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const SheetSchema = new Schema<SheetDocument>(
  {
    title: { type: String, trim: true, default: null },
    group: { type: Schema.Types.ObjectId, ref: "Group", index: true, default: null },
    scheduledFor: { type: Date, required: true, index: true },
    createdBy: { type: String, trim: true, default: null },
    locked: { type: Boolean, default: false },
    tags: { type: [String], default: [] },
    notes: { type: String, default: null },
  },
  { timestamps: true }
);

SheetSchema.index({ group: 1, scheduledFor: -1 });
SheetSchema.index({ createdAt: -1 });

export const Sheet = model<SheetDocument>("Sheet", SheetSchema);

