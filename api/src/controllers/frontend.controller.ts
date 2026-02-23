import { Request, Response } from "express";
import {
  createSheetByName,
  getFrontendSheetByName,
  deleteSheetByName,
  bulkSetAttendanceByDate,
  setSpecialDay,
  patchStudentAttendance,
  updateGroupModules,
  clearAttendanceByDate,
} from "../services/frontend.service";
import { logger } from "../utils/logger";

export async function create(req: Request, res: Response) {
  const { name, students, modules } = req.body as { name: string; students: any[]; modules?: any[] };
  // Log payload again upon entering controller for correlation
  const l: any = (req as any).log || logger;
  l.info({ name, studentsCount: Array.isArray(students) ? students.length : undefined, modulesCount: Array.isArray(modules) ? modules.length : undefined }, "fe.createSheet.controller");
  const out = await createSheetByName(name, students || [], modules || []);
  res.status(201).json(out);
}

export async function get(req: Request, res: Response) {
  const name = req.params.name;
  const sheet = await getFrontendSheetByName(name);
  if (!sheet) return res.status(404).json({ error: "Sheet not found" });
  res.json(sheet);
}

export async function remove(req: Request, res: Response) {
  await deleteSheetByName(req.params.name);
  res.status(204).send();
}

export async function putDayAttendance(req: Request, res: Response) {
  const { name, date } = req.params as any;
  const { data, moduleId } = req.body as { data: Record<string, number>; moduleId?: string };
  await bulkSetAttendanceByDate(name, date, data || {}, moduleId);
  res.json({ ok: true });
}

export async function setSpecial(req: Request, res: Response) {
  const { name, date } = req.params as any;
  const { type, moduleId } = req.body as { type: "holiday" | "no-class"; moduleId?: string };
  await setSpecialDay(name, date, type, moduleId);
  res.json({ ok: true });
}

export async function patchStudent(req: Request, res: Response) {
  const { name, date, studentId } = req.params as any;
  const { status, moduleId } = req.body as { status: number; moduleId?: string };
  await patchStudentAttendance(name, date, studentId, status, moduleId);
  res.json({ ok: true });
}

export async function updateModules(req: Request, res: Response) {
  const { name } = req.params as any;
  const { modules } = req.body as { modules: { id: string; name: string; dayCount: number }[] };
  const updated = await updateGroupModules(name, modules);
  res.json({ modules: updated });
}

export async function clearDay(req: Request, res: Response) {
  const { name, date } = req.params as any;
  const { moduleId } = req.query as any;
  const out = await clearAttendanceByDate(name, date, moduleId);
  res.json(out);
}

