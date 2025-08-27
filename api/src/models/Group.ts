import { Schema, model, Types, Document } from "mongoose";

export interface GroupDocument extends Document<Types.ObjectId> {
  name: string;
  description?: string;
  createdAt: Date;
  updatedAt: Date;
}

const GroupSchema = new Schema<GroupDocument>(
  {
    name: { type: String, required: true, trim: true },
    description: { type: String, trim: true },
  },
  { timestamps: true }
);

GroupSchema.index({ name: 1 }, { unique: false });

export const Group = model<GroupDocument>("Group", GroupSchema);

