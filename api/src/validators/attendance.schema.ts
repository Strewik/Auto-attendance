import { z } from "zod";
import { objectId } from "./common.schema";

export const bulkUpsertAttendanceBody = z.object({
  records: z.array(
    z.object({
      member: objectId,
      status: z.enum(["present", "absent", "late", "excused"]),
      checkInAt: z.coerce.date().optional(),
      notes: z.string().max(1000).optional(),
      updatedBy: z.string().max(200).optional(),
    })
  ),
});

export const patchAttendanceBody = z.object({
  status: z.enum(["present", "absent", "late", "excused"]).optional(),
  checkInAt: z.coerce.date().nullable().optional(),
  notes: z.string().max(1000).nullable().optional(),
  updatedBy: z.string().max(200).optional(),
});

export const attendanceParams = z.object({
  sheetId: objectId,
  memberId: objectId,
});

