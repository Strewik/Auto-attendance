import { Types } from "mongoose";
import dayjs from "dayjs";
import { Group } from "../models/Group";
import { Member } from "../models/Member";
import { Sheet } from "../models/Sheet";
import { AttendanceRecord } from "../models/AttendanceRecord";

function dateOnlyToDate(d: string): Date {
  // Treat input yyyy-MM-dd as UTC midnight
  return dayjs(d).startOf("day").toDate();
}

function isSpecialSheet(tags?: string[] | null): { special: boolean; type?: "holiday" | "no-class" } {
  const t = (tags || []).find((x) => x.startsWith("special:"));
  if (!t) return { special: false };
  const type = t.split(":")[1];
  if (type === "holiday" || type === "no-class") return { special: true, type } as any;
  return { special: true };
}

export async function createSheetByName(name: string, students: { id: string; firstName: string; lastName: string; email?: string; phoneNumber?: string }[]) {
  // Ensure unique group name for this simple FE integration
  const existing = await Group.findOne({ name }).lean();
  if (existing) {
    const err: any = new Error("Sheet with this name already exists");
    err.statusCode = 409;
    throw err;
  }
  const group = await Group.create({ name });
  if (students?.length) {
    const bulk = students.map((s) => ({
      updateOne: {
        filter: { group: group._id, externalId: s.id },
        update: { $setOnInsert: { group: group._id, externalId: s.id, firstName: s.firstName, lastName: s.lastName, email: s.email || null, phone: s.phoneNumber || null } },
        upsert: true,
      },
    }));
    await Member.bulkWrite(bulk);
  }
  return { id: String(group._id), name };
}

export async function getFrontendSheetByName(name: string) {
  const group = await Group.findOne({ name }).lean();
  if (!group) return null;
  const members = await Member.find({ group: group._id }).sort({ lastName: 1, firstName: 1 }).lean();
  const sessions = await Sheet.find({ group: group._id }).lean();

  // Build attendanceData map
  const attendanceData: Record<string, any> = {};
  // Preload records per session id
  const sessionIds = sessions.map((s) => s._id);
  const records = await AttendanceRecord.find({ sheet: { $in: sessionIds } }).lean();
  const bySheet: Record<string, any[]> = {};
  for (const r of records) {
    const key = String(r.sheet);
    (bySheet[key] ||= []).push(r);
  }

  for (const s of sessions) {
    const dateStr = dayjs(s.scheduledFor).format("YYYY-MM-DD");
    const special = isSpecialSheet(s.tags);
    if (special.special) {
      attendanceData[dateStr] = { type: "special", specialType: special.type, data: {} };
      continue;
    }
    // Initialize with empty map; we'll fill using member mapping below
    attendanceData[dateStr] = { type: "regular", data: {} };
  }

  // Build student map for quick lookup
  const memberById = new Map<string, any>();
  for (const m of members) memberById.set(String(m._id), m);
  // Fill day maps with both present (1) and absent (0)
  for (const s of sessions) {
    const dateStr = dayjs(s.scheduledFor).format("YYYY-MM-DD");
    const special = isSpecialSheet(s.tags);
    if (special.special) continue;
    const dayMap: Record<string, number> = attendanceData[dateStr]?.data || {};
    const recs = await AttendanceRecord.find({ sheet: s._id }).select({ member: 1, status: 1 }).lean();
    for (const r of recs) {
      const m = memberById.get(String(r.member));
      if (m?.externalId) dayMap[m.externalId] = r.status === "present" ? 1 : 0;
    }
    attendanceData[dateStr] = { type: "regular", data: dayMap };
  }

  const students = members.map((m) => ({
    id: m.externalId || String(m._id),
    firstName: m.firstName,
    lastName: m.lastName,
    email: m.email || "",
    phoneNumber: m.phone || "",
  }));

  // Compute created/modified timestamps heuristically
  const createdAt = sessions.length ? sessions.reduce((min, s) => (s.createdAt < min ? s.createdAt : min), sessions[0].createdAt) : group.createdAt;
  const lastModified = sessions.length ? sessions.reduce((max, s) => (s.updatedAt > max ? s.updatedAt : max), sessions[0].updatedAt) : group.updatedAt;

  return { name: group.name, students, attendanceData, createdAt, lastModified };
}

export async function deleteSheetByName(name: string) {
  const group = await Group.findOne({ name });
  if (!group) return;
  const sessionIds = (await Sheet.find({ group: group._id }).select({ _id: 1 })).map((s) => s._id);
  await AttendanceRecord.deleteMany({ sheet: { $in: sessionIds } });
  await Sheet.deleteMany({ group: group._id });
  await Member.deleteMany({ group: group._id });
  await Group.findByIdAndDelete(group._id);
}

async function ensureSession(groupId: Types.ObjectId, dateStr: string) {
  const date = dateOnlyToDate(dateStr);
  let sheet = await Sheet.findOne({ group: groupId, scheduledFor: date });
  if (!sheet) {
    sheet = await Sheet.create({ group: groupId, scheduledFor: date, title: null, locked: false, tags: [] });
  }
  return sheet;
}

export async function bulkSetAttendanceByDate(name: string, dateStr: string, data: Record<string, number>) {
  const group = await Group.findOne({ name });
  if (!group) return null;
  const members = await Member.find({ group: group._id }).lean();
  const memberByExternal: Record<string, Types.ObjectId> = {};
  for (const m of members) if (m.externalId) memberByExternal[m.externalId] = m._id;

  const sheet = await ensureSession(group._id, dateStr);
  // Clear any special tags since we're setting regular attendance
  if ((sheet.tags || []).some((t) => t.startsWith("special:"))) {
    sheet.tags = (sheet.tags || []).filter((t) => !t.startsWith("special:"));
    await sheet.save();
  }

  const sId = sheet._id;
  const presentIds: Types.ObjectId[] = [];
  for (const [extId, statusNum] of Object.entries(data || {})) {
    if (statusNum === 1 && memberByExternal[extId]) presentIds.push(memberByExternal[extId]);
  }

  // Upsert both presents and absents in bulk
  const allMemberIds: Types.ObjectId[] = members.map((m) => m._id as Types.ObjectId);
  const presentSet = new Set(presentIds.map((id) => String(id)));
  const absentIds: Types.ObjectId[] = allMemberIds.filter((id) => !presentSet.has(String(id)));

  const ops = [
    ...presentIds.map((mId) => ({
      updateOne: {
        filter: { sheet: sId, member: mId },
        update: { $setOnInsert: { sheet: sId, member: mId }, $set: { status: "present" } },
        upsert: true,
      },
    })),
    ...absentIds.map((mId) => ({
      updateOne: {
        filter: { sheet: sId, member: mId },
        update: { $setOnInsert: { sheet: sId, member: mId }, $set: { status: "absent" } },
        upsert: true,
      },
    })),
  ];

  if (ops.length) await AttendanceRecord.bulkWrite(ops);

  return { ok: true };
}

export async function setSpecialDay(name: string, dateStr: string, type: "holiday" | "no-class") {
  const group = await Group.findOne({ name });
  if (!group) return null;
  const sheet = await ensureSession(group._id, dateStr);
  // Clear attendance
  await AttendanceRecord.deleteMany({ sheet: sheet._id });
  sheet.tags = ["special:" + type];
  await sheet.save();
  return { ok: true };
}

export async function patchStudentAttendance(name: string, dateStr: string, studentExternalId: string, status: number) {
  const group = await Group.findOne({ name });
  if (!group) return null;
  const member = await Member.findOne({ group: group._id, externalId: studentExternalId });
  if (!member) return null;
  const sheet = await ensureSession(group._id, dateStr);
  // If special currently, remove special tag as we're recording regular attendance now
  if ((sheet.tags || []).some((t) => t.startsWith("special:"))) {
    sheet.tags = (sheet.tags || []).filter((t) => !t.startsWith("special:"));
    await sheet.save();
  }
  if (status === 1) {
    await AttendanceRecord.updateOne(
      { sheet: sheet._id, member: member._id },
      { $setOnInsert: { sheet: sheet._id, member: member._id }, $set: { status: "present" } },
      { upsert: true }
    );
  } else {
    await AttendanceRecord.updateOne(
      { sheet: sheet._id, member: member._id },
      { $setOnInsert: { sheet: sheet._id, member: member._id }, $set: { status: "absent" } },
      { upsert: true }
    );
  }
  return { ok: true };
}

