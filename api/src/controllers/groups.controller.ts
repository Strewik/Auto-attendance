import { Request, Response } from "express";
import * as svc from "../services/groups.service";
import { getNextCursor } from "../utils/pagination";

export async function create(req: Request, res: Response) {
  const group = await svc.createGroup(req.body);
  res.status(201).json(group);
}

export async function list(req: Request, res: Response) {
  const { limit, cursor } = req.query as any;
  const items = await svc.listGroups(limit, cursor);
  res.json({ data: items, nextCursor: getNextCursor(items, limit) });
}

export async function get(req: Request, res: Response) {
  const g = await svc.getGroup(req.params.id);
  if (!g) return res.status(404).json({ error: "Group not found" });
  res.json(g);
}

export async function update(req: Request, res: Response) {
  const g = await svc.updateGroup(req.params.id, req.body);
  if (!g) return res.status(404).json({ error: "Group not found" });
  res.json(g);
}

export async function remove(req: Request, res: Response) {
  await svc.deleteGroup(req.params.id);
  res.status(204).send();
}

