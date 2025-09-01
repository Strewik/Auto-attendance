import { Schema, model, Types, Document } from "mongoose";

export interface ModuleDef {
  id: string;
  name: string;
  dayCount: number;
}

export interface GroupDocument extends Document<Types.ObjectId> {
  name: string;
  description?: string;
  modules?: ModuleDef[];
  createdAt: Date;
  updatedAt: Date;
}

const ModuleDefSchema = new Schema<ModuleDef>(
  {
    id: { type: String, required: true },
    name: { type: String, required: true },
    dayCount: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const GroupSchema = new Schema<GroupDocument>(
  {
    name: { type: String, required: true, trim: true },
    description: { type: String, trim: true },
    modules: { type: [ModuleDefSchema], default: [] },
  },
  { timestamps: true }
);

GroupSchema.index({ name: 1 }, { unique: false });

export const Group = model<GroupDocument>("Group", GroupSchema);

