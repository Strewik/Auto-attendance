import { Schema, model, Types, Document } from "mongoose";

export interface MemberDocument extends Document<Types.ObjectId> {
  group?: Types.ObjectId | null;
  externalId?: string | null;
  firstName: string;
  lastName: string;
  email?: string | null;
  phone?: string | null;
  createdAt: Date;
  updatedAt: Date;
  fullName: string;
}

const MemberSchema = new Schema<MemberDocument>(
  {
    group: { type: Schema.Types.ObjectId, ref: "Group", index: true, default: null },
    externalId: { type: String, trim: true, default: null },
    firstName: { type: String, required: true, trim: true },
    lastName: { type: String, required: true, trim: true },
    email: { type: String, trim: true, lowercase: true, default: null },
    phone: { type: String, trim: true, default: null },
  },
  { timestamps: true, toJSON: { virtuals: true }, toObject: { virtuals: true } }
);

MemberSchema.virtual("fullName").get(function (this: MemberDocument) {
  return `${this.firstName} ${this.lastName}`.trim();
});

// Unique per group if externalId is set
MemberSchema.index(
  { group: 1, externalId: 1 },
  { unique: true, partialFilterExpression: { externalId: { $type: "string" } } }
);

MemberSchema.index({ lastName: 1, firstName: 1 });

export const Member = model<MemberDocument>("Member", MemberSchema);

