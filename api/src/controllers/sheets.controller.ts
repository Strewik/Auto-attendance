import { Request, Response } from "express";
import * as svc from "../services/sheets.service";
import { getNextCursor } from "../utils/pagination";
import { format } from "fast-csv";

export async function create(req: Request, res: Response) {
  const { initialRecords, ...sheet } = req.body;
  const created = await svc.createSheet(sheet, initialRecords);
  res.status(201).json(created);
}

export async function list(req: Request, res: Response) {
  const { limit, cursor, group, from, to } = req.query as any;
  const items = await svc.listSheets(limit, cursor, { group, from, to });
  res.json({ data: items, nextCursor: getNextCursor(items, limit) });
}

export async function get(req: Request, res: Response) {
  const s = await svc.getSheet(req.params.id);
  if (!s) return res.status(404).json({ error: "Sheet not found" });
  res.json(s);
}

export async function update(req: Request, res: Response) {
  const s = await svc.updateSheet(req.params.id, req.body);
  if (!s) return res.status(404).json({ error: "Sheet not found" });
  res.json(s);
}

export async function remove(req: Request, res: Response) {
  await svc.deleteSheet(req.params.id);
  res.status(204).send();
}

export async function getAttendance(req: Request, res: Response) {
  const rows = await svc.listAttendance(req.params.id);
  res.json({ data: rows });
}

export async function bulkUpsertAttendance(req: Request, res: Response) {
  const stats = await svc.bulkUpsertAttendance(req.params.id, req.body.records);
  res.json(stats);
}

export async function patchAttendance(req: Request, res: Response) {
  const updated = await svc.patchAttendance(req.params.sheetId, req.params.memberId, req.body);
  if (!updated) return res.status(404).json({ error: "Attendance record not found" });
  res.json(updated);
}

export async function exportCsv(req: Request, res: Response) {
  const rows = await svc.listAttendance(req.params.id);
  res.setHeader("Content-Type", "text/csv");
  res.setHeader("Content-Disposition", `attachment; filename=sheet_${req.params.id}.csv`);

  const csvStream = format({ headers: true });
  csvStream.pipe(res);
  for (const r of rows) {
    csvStream.write({
      memberId: r.member._id,
      fullName: `${r.member.firstName} ${r.member.lastName}`.trim(),
      externalId: r.member.externalId || "",
      status: r.status,
      checkInAt: r.checkInAt ? new Date(r.checkInAt).toISOString() : "",
      notes: r.notes || "",
      updatedBy: r.updatedBy || "",
    });
  }
  csvStream.end();
}

