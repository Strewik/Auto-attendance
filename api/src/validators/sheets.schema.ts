import { z } from "zod";
import { objectId, paginationQuery } from "./common.schema";

export const createSheetBody = z.object({
  title: z.string().max(200).optional(),
  group: objectId.optional(),
  scheduledFor: z.coerce.date(),
  createdBy: z.string().max(200).optional(),
  tags: z.array(z.string().max(100)).optional(),
  notes: z.string().max(2000).optional(),
  locked: z.boolean().optional(),
  initialRecords: z
    .array(
      z.object({
        member: objectId,
        status: z.enum(["present", "absent", "late", "excused"]).optional(),
        checkInAt: z.coerce.date().optional(),
        notes: z.string().max(1000).optional(),
        updatedBy: z.string().max(200).optional(),
      })
    )
    .optional(),
});

export const updateSheetBody = z.object({
  title: z.string().max(200).nullable().optional(),
  group: objectId.nullable().optional(),
  scheduledFor: z.coerce.date().optional(),
  createdBy: z.string().max(200).nullable().optional(),
  tags: z.array(z.string().max(100)).optional(),
  notes: z.string().max(2000).nullable().optional(),
  locked: z.boolean().optional(),
});

export const listSheetsQuery = paginationQuery.extend({
  group: objectId.optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
});

