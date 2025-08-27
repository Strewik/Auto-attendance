import { Request, Response } from "express";
import * as svc from "../services/members.service";
import { getNextCursor } from "../utils/pagination";

export async function create(req: Request, res: Response) {
  const m = await svc.createMember(req.body);
  res.status(201).json(m);
}

export async function list(req: Request, res: Response) {
  const { limit, cursor, group, q } = req.query as any;
  const items = await svc.listMembers(limit, cursor, { group, q });
  res.json({ data: items, nextCursor: getNextCursor(items, limit) });
}

export async function get(req: Request, res: Response) {
  const m = await svc.getMember(req.params.id);
  if (!m) return res.status(404).json({ error: "Member not found" });
  res.json(m);
}

export async function update(req: Request, res: Response) {
  const m = await svc.updateMember(req.params.id, req.body);
  if (!m) return res.status(404).json({ error: "Member not found" });
  res.json(m);
}

export async function remove(req: Request, res: Response) {
  await svc.deleteMember(req.params.id);
  res.status(204).send();
}

