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

export async function createSheetByName(name: string, students: { id: string; firstName: string; lastName: string; email?: string; phoneNumber?: string }[], modules: { id: string; name: string; dayCount: number }[] = []) {
  // Ensure unique group name for this simple FE integration
  const existing = await Group.findOne({ name }).lean();
  if (existing) {
    const err: any = new Error("Sheet with this name already exists");
    err.statusCode = 409;
    throw err;
  }
  const group = await Group.create({ name, modules: (modules || []).map(m => ({ id: m.id, name: m.name, dayCount: m.dayCount || 0 })) });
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

  // Build module-specific attendance and an aggregated per-day view
  const attendanceByModule: Record<string, any> = {};
  const attendanceData: Record<string, any> = {};

  // Preload records per session id
  const sessionIds = sessions.map((s) => s._id);
  const records = await AttendanceRecord.find({ sheet: { $in: sessionIds } }).lean();
  const bySheet: Record<string, any[]> = {};
  for (const r of records) {
    const key = String(r.sheet);
    (bySheet[key] ||= []).push(r);
  }

  // Build student map for quick lookup
  const memberById = new Map<string, any>();
  for (const m of members) memberById.set(String(m._id), m);

  for (const s of sessions) {
    const dateStr = dayjs(s.scheduledFor).format("YYYY-MM-DD");
    const special = isSpecialSheet(s.tags);
    const moduleTag = (s.tags || []).find((t) => t.startsWith("module:"));
    const moduleId = moduleTag ? moduleTag.split(":")[1] : "__unassigned__";

    if (special.special) {
      // Record special state at module level only; do not override aggregated per-day view
      (attendanceByModule[moduleId] ||= {});
      attendanceByModule[moduleId][dateStr] = { type: "special", specialType: special.type, data: {} } as any;
      continue;
    }

    // Build module-specific map
    const dayMap: Record<string, number> = {};
    const recs = await AttendanceRecord.find({ sheet: s._id }).select({ member: 1, status: 1 }).lean();
    for (const r of recs) {
      const m = memberById.get(String(r.member));
      if (m?.externalId) dayMap[m.externalId] = r.status === "present" ? 1 : 0;
    }
    (attendanceByModule[moduleId] ||= {});
    attendanceByModule[moduleId][dateStr] = { type: "regular", data: dayMap };

    // Update aggregated per-day view: present if present in any module session
    const agg = attendanceData[dateStr] && attendanceData[dateStr].type === 'regular' ? (attendanceData[dateStr].data || {}) : {};
    const combined: Record<string, number> = { ...agg };
    for (const [sid, statusNum] of Object.entries(dayMap)) {
      if (statusNum === 1) combined[sid] = 1; else if (combined[sid] !== 1) combined[sid] = 0;
    }
    attendanceData[dateStr] = { type: 'regular', data: combined };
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

  return { name: group.name, students, attendanceData, attendanceByModule, createdAt, lastModified, modules: group.modules || [] };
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

async function ensureSession(groupId: Types.ObjectId, dateStr: string, moduleId?: string) {
  const date = dateOnlyToDate(dateStr);
  let query: any = { group: groupId, scheduledFor: date };
  if (moduleId) {
    query.tags = { $in: ["module:" + moduleId] };
  }
  let sheet = await Sheet.findOne(query);
  if (!sheet) {
    const tags = moduleId ? ["module:" + moduleId] : [];
    sheet = await Sheet.create({ group: groupId, scheduledFor: date, title: null, locked: false, tags });
  }
  return sheet;
}

export async function bulkSetAttendanceByDate(name: string, dateStr: string, data: Record<string, number>, moduleId?: string) {
  const group = await Group.findOne({ name });
  if (!group) return null;
  const members = await Member.find({ group: group._id }).lean();
  const memberByExternal: Record<string, Types.ObjectId> = {};
  for (const m of members) if (m.externalId) memberByExternal[m.externalId] = m._id;

  const sheet = await ensureSession(group._id, dateStr, moduleId);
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

export async function setSpecialDay(name: string, dateStr: string, type: "holiday" | "no-class", moduleId?: string) {
  const group = await Group.findOne({ name });
  if (!group) return null;
  // Ensure we mark special at module granularity when moduleId is provided
  const sheet = await ensureSession(group._id, dateStr, moduleId);
  // Clear attendance for this session
  await AttendanceRecord.deleteMany({ sheet: sheet._id });
  // Preserve module tag and attach special tag for this session only
  const existingTags = Array.isArray(sheet.tags) ? sheet.tags : [];
  const filtered = existingTags.filter((t) => !t.startsWith("special:"));
  const nextTags = new Set(filtered);
  nextTags.add("special:" + type);
  if (moduleId) nextTags.add("module:" + moduleId);
  sheet.tags = Array.from(nextTags);
  await sheet.save();
  return { ok: true };
}

export async function patchStudentAttendance(name: string, dateStr: string, studentExternalId: string, status: number, moduleId?: string) {
  const group = await Group.findOne({ name });
  if (!group) return null;
  const member = await Member.findOne({ group: group._id, externalId: studentExternalId });
  if (!member) return null;
  const sheet = await ensureSession(group._id, dateStr, moduleId);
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

export async function updateGroupModules(name: string, modules: { id: string; name: string; dayCount: number }[]) {
  const group = await Group.findOne({ name });
  if (!group) return [];
  group.modules = (modules || []).map((m) => ({ id: String(m.id), name: String(m.name), dayCount: Math.max(0, Number(m.dayCount) || 0) }));
  await group.save();
  return group.modules || [];
}

export async function clearAttendanceByDate(name: string, dateStr: string, moduleId?: string) {
  const group = await Group.findOne({ name });
  if (!group) return { ok: false, deletedRecords: 0, deletedSessions: 0 } as any;

  const date = dateOnlyToDate(dateStr);
  const sessionQuery: any = { group: group._id, scheduledFor: date };
  if (moduleId) sessionQuery.tags = { $in: ["module:" + moduleId] };

  const sessions = await Sheet.find(sessionQuery);
  if (!sessions.length) return { ok: true, deletedRecords: 0, deletedSessions: 0 } as any;

  const sIds = sessions.map((s) => s._id);
  const delRes = await AttendanceRecord.deleteMany({ sheet: { $in: sIds } });

  let deletedSessions = 0;
  for (const s of sessions) {
    // Remove special tag(s) so that clearing can also remove special-day markers
    const prevTags = Array.isArray(s.tags) ? s.tags : [];
    const withoutSpecial = prevTags.filter((t) => !t.startsWith("special:"));
    s.tags = withoutSpecial;
    await s.save();

    const remaining = await AttendanceRecord.countDocuments({ sheet: s._id });
    // If no attendance remains, delete the session doc (regardless of module tag)
    if (remaining === 0) {
      await Sheet.deleteOne({ _id: s._id });
      deletedSessions += 1;
    }
  }

  return { ok: true, deletedRecords: (delRes as any).deletedCount || 0, deletedSessions } as any;
}

