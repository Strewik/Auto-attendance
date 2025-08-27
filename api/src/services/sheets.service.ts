import mongoose, { FilterQuery, Types } from "mongoose";
import { Sheet, SheetDocument } from "../models/Sheet";
import { AttendanceRecord, AttendanceRecordDocument } from "../models/AttendanceRecord";

export async function createSheet(input: Partial<SheetDocument>, initialRecords?: Partial<AttendanceRecordDocument>[]) {
  const session = await mongoose.startSession();
  session.startTransaction();
  try {
    const sheet = await Sheet.create([input], { session });
    const sheetId = sheet[0]._id;

    if (initialRecords && initialRecords.length > 0) {
      const ops = initialRecords.map((r) => ({
        updateOne: {
          filter: { sheet: sheetId, member: new Types.ObjectId(String(r.member)) },
          update: {
            $setOnInsert: { sheet: sheetId, member: new Types.ObjectId(String(r.member)) },
            $set: {
              status: r.status || "absent",
              checkInAt: r.checkInAt ?? null,
              notes: r.notes ?? null,
              updatedBy: r.updatedBy ?? null,
            },
          },
          upsert: true,
        },
      }));
      if (ops.length) await AttendanceRecord.bulkWrite(ops, { session });
    }

    await session.commitTransaction();
    return (await Sheet.findById(sheetId).lean())!;
  } catch (e) {
    await session.abortTransaction();
    throw e;
  } finally {
    session.endSession();
  }
}

export async function listSheets(limit: number, cursor?: string, opts?: { group?: string; from?: Date; to?: Date }) {
  const filter: FilterQuery<SheetDocument> = {};
  if (cursor) filter._id = { $gt: new Types.ObjectId(cursor) } as any;
  if (opts?.group) filter.group = new Types.ObjectId(opts.group);
  if (opts?.from || opts?.to) {
    filter.scheduledFor = {} as any;
    if (opts.from) (filter.scheduledFor as any).$gte = opts.from;
    if (opts.to) (filter.scheduledFor as any).$lte = opts.to;
  }
  return Sheet.find(filter).sort({ _id: 1 }).limit(limit).lean();
}

export async function getSheet(id: string) {
  return Sheet.findById(id).lean();
}

export async function getSheetSummary(id: string) {
  const sheetId = new Types.ObjectId(id);
  const summary = await AttendanceRecord.aggregate([
    { $match: { sheet: sheetId } },
    { $group: { _id: "$status", count: { $sum: 1 } } },
  ]);
  const counts: Record<string, number> = { present: 0, absent: 0, late: 0, excused: 0 };
  summary.forEach((x: any) => {
    counts[x._id] = x.count;
  });
  return counts;
}

export async function updateSheet(id: string, patch: Partial<SheetDocument>) {
  return Sheet.findByIdAndUpdate(id, { $set: patch }, { new: true }).lean();
}

export async function deleteSheet(id: string) {
  const session = await mongoose.startSession();
  session.startTransaction();
  try {
    const sheetId = new Types.ObjectId(id);
    await AttendanceRecord.deleteMany({ sheet: sheetId }, { session });
    await Sheet.findByIdAndDelete(sheetId, { session });
    await session.commitTransaction();
  } catch (e) {
    await session.abortTransaction();
    throw e;
  } finally {
    session.endSession();
  }
}

export async function listAttendance(sheetId: string) {
  const sId = new Types.ObjectId(sheetId);
  return AttendanceRecord.aggregate([
    { $match: { sheet: sId } },
    { $lookup: { from: "members", localField: "member", foreignField: "_id", as: "member" } },
    { $unwind: "$member" },
    { $project: { _id: 1, member: { _id: "$member._id", firstName: "$member.firstName", lastName: "$member.lastName", externalId: "$member.externalId" }, status: 1, checkInAt: 1, notes: 1, updatedBy: 1, createdAt: 1, updatedAt: 1 } },
    { $sort: { _id: 1 } },
  ]).exec();
}

export async function bulkUpsertAttendance(sheetId: string, records: { member: string; status: string; checkInAt?: Date; notes?: string; updatedBy?: string }[]) {
  const sId = new Types.ObjectId(sheetId);
  const ops = records.map((r) => ({
    updateOne: {
      filter: { sheet: sId, member: new Types.ObjectId(r.member) },
      update: {
        $setOnInsert: { sheet: sId, member: new Types.ObjectId(r.member) },
        $set: { status: r.status, checkInAt: r.checkInAt ?? null, notes: r.notes ?? null, updatedBy: r.updatedBy ?? null },
      },
      upsert: true,
    },
  }));
  if (!ops.length) return { matched: 0, upserted: 0, modified: 0 };
  const res = await AttendanceRecord.bulkWrite(ops);
  return { matched: res.matchedCount, modified: res.modifiedCount, upserted: res.upsertedCount } as any;
}

export async function patchAttendance(sheetId: string, memberId: string, patch: Partial<AttendanceRecordDocument>) {
  const sId = new Types.ObjectId(sheetId);
  const mId = new Types.ObjectId(memberId);
  return AttendanceRecord.findOneAndUpdate({ sheet: sId, member: mId }, { $set: patch }, { new: true, upsert: false }).lean();
}

