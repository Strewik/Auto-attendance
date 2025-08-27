import { Request, Response } from "express";
import {
  createSheetByName,
  getFrontendSheetByName,
  deleteSheetByName,
  bulkSetAttendanceByDate,
  setSpecialDay,
  patchStudentAttendance,
} from "../services/frontend.service";
import { logger } from "../utils/logger";

export async function create(req: Request, res: Response) {
  const { name, students } = req.body as { name: string; students: any[] };
  // Log payload again upon entering controller for correlation
  const l: any = (req as any).log || logger;
  l.info({ name, studentsCount: Array.isArray(students) ? students.length : undefined }, "fe.createSheet.controller");
  const out = await createSheetByName(name, students || []);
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
  const { data } = req.body as { data: Record<string, number> };
  await bulkSetAttendanceByDate(name, date, data || {});
  res.json({ ok: true });
}

export async function setSpecial(req: Request, res: Response) {
  const { name, date } = req.params as any;
  const { type } = req.body as { type: "holiday" | "no-class" };
  await setSpecialDay(name, date, type);
  res.json({ ok: true });
}

export async function patchStudent(req: Request, res: Response) {
  const { name, date, studentId } = req.params as any;
  const { status } = req.body as { status: number };
  await patchStudentAttendance(name, date, studentId, status);
  res.json({ ok: true });
}

