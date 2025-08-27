import { FilterQuery, Types } from "mongoose";
import { Member, MemberDocument } from "../models/Member";

export async function createMember(input: Partial<MemberDocument>) {
  const doc = await Member.create(input);
  return doc.toObject();
}

export async function listMembers(limit: number, cursor?: string, opts?: { group?: string; q?: string }) {
  const filter: FilterQuery<MemberDocument> = {};
  if (cursor) filter._id = { $gt: new Types.ObjectId(cursor) } as any;
  if (opts?.group) filter.group = new Types.ObjectId(opts.group);
  if (opts?.q) {
    const rex = new RegExp(opts.q, "i");
    (filter as any).$or = [{ firstName: rex }, { lastName: rex }, { externalId: rex }];
  }
  return Member.find(filter).sort({ _id: 1 }).limit(limit).lean();
}

export async function getMember(id: string) {
  return Member.findById(id).lean();
}

export async function updateMember(id: string, patch: Partial<MemberDocument>) {
  return Member.findByIdAndUpdate(id, { $set: patch }, { new: true }).lean();
}

export async function deleteMember(id: string) {
  await Member.findByIdAndDelete(id);
}

