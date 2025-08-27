import { FilterQuery, Types } from "mongoose";
import { Group, GroupDocument } from "../models/Group";

export async function createGroup(input: Partial<GroupDocument>) {
  const doc = await Group.create(input);
  return doc.toObject();
}

export async function listGroups(limit: number, cursor?: string) {
  const filter: FilterQuery<GroupDocument> = {};
  if (cursor) {
    filter._id = { $gt: new Types.ObjectId(cursor) } as any;
  }
  const items = await Group.find(filter).sort({ _id: 1 }).limit(limit).lean();
  return items;
}

export async function getGroup(id: string) {
  return Group.findById(id).lean();
}

export async function updateGroup(id: string, patch: Partial<GroupDocument>) {
  return Group.findByIdAndUpdate(id, { $set: patch }, { new: true }).lean();
}

export async function deleteGroup(id: string) {
  await Group.findByIdAndDelete(id);
}

