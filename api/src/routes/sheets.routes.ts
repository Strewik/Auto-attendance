import { Router } from "express";
import * as ctrl from "../controllers/sheets.controller";
import { validate } from "../middleware/validate";
import { asyncHandler } from "../middleware/asyncHandler";
import { createSheetBody, listSheetsQuery, updateSheetBody } from "../validators/sheets.schema";
import { bulkUpsertAttendanceBody, attendanceParams } from "../validators/attendance.schema";
import { z } from "zod";
import { objectId } from "../validators/common.schema";

const router = Router();

router.post("/", validate({ body: createSheetBody }), asyncHandler(ctrl.create));
router.get("/", validate({ query: listSheetsQuery }), asyncHandler(ctrl.list));
router.get("/:id", validate({ params: z.object({ id: objectId }) }), asyncHandler(ctrl.get));
router.patch("/:id", validate({ params: z.object({ id: objectId }), body: updateSheetBody }), asyncHandler(ctrl.update));
router.delete("/:id", validate({ params: z.object({ id: objectId }) }), asyncHandler(ctrl.remove));

router.get("/:id/attendance", validate({ params: z.object({ id: objectId }) }), asyncHandler(ctrl.getAttendance));
router.put("/:id/attendance", validate({ params: z.object({ id: objectId }), body: bulkUpsertAttendanceBody }), asyncHandler(ctrl.bulkUpsertAttendance));
router.patch("/:sheetId/attendance/:memberId", validate({ params: attendanceParams }), asyncHandler(ctrl.patchAttendance));
router.get("/:id/export.csv", validate({ params: z.object({ id: objectId }) }), asyncHandler(ctrl.exportCsv));

export default router;

