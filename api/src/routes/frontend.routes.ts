import { Router } from "express";
import { z } from "zod";
import { validate } from "../middleware/validate";
import { asyncHandler } from "../middleware/asyncHandler";
import * as ctrl from "../controllers/frontend.controller";
import { logBody } from "../middleware/logBody";

const router = Router();

const createBody = z.object({
  name: z.string().min(1),
  students: z
    .array(
      z.object({
        id: z.string().min(1),
        firstName: z.string().min(1).max(200),
        lastName: z.string().min(1).max(200),
        email: z.union([z.string().email(), z.literal("")]).optional(),
        phoneNumber: z.string().optional(),
      })
    )
    .default([]),
  modules: z
    .array(
      z.object({
        id: z.string().min(1),
        name: z.string().min(1).max(200),
        dayCount: z.number().int().min(0),
      })
    )
    .optional()
    .default([]),
});

const dateParam = z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) });
const nameParam = z.object({ name: z.string().min(1) });

router.post("/sheets", logBody("fe.createSheet.body"), validate({ body: createBody }), asyncHandler(ctrl.create));
router.get("/sheets/:name", validate({ params: nameParam }), asyncHandler(ctrl.get));
router.delete("/sheets/:name", validate({ params: nameParam }), asyncHandler(ctrl.remove));

router.put(
  "/sheets/:name/dates/:date/attendance",
  validate({ params: nameParam.merge(dateParam), body: z.object({ data: z.record(z.number().int().min(0).max(1)), moduleId: z.string().min(1).optional() }) }),
  asyncHandler(ctrl.putDayAttendance)
);

const clearQuery = z.object({ moduleId: z.string().min(1).optional() });
router.delete(
  "/sheets/:name/dates/:date/attendance",
  validate({ params: nameParam.merge(dateParam), query: clearQuery }),
  asyncHandler(ctrl.clearDay)
);

router.patch(
  "/sheets/:name/dates/:date/special",
  validate({ params: nameParam.merge(dateParam), body: z.object({ type: z.enum(["holiday", "no-class"]), moduleId: z.string().min(1).optional() }) }),
  asyncHandler(ctrl.setSpecial)
);

router.patch(
  "/sheets/:name/dates/:date/students/:studentId",
  validate({ params: nameParam.merge(dateParam).extend({ studentId: z.string().min(1) }), body: z.object({ status: z.number().int().min(0).max(1), moduleId: z.string().min(1).optional() }) }),
  asyncHandler(ctrl.patchStudent)
);

router.patch(
  "/sheets/:name/modules",
  validate({
    params: nameParam,
    body: z.object({
      modules: z.array(
        z.object({ id: z.string().min(1), name: z.string().min(1).max(200), dayCount: z.number().int().min(0) })
      )
    })
  }),
  asyncHandler(ctrl.updateModules)
);

export default router;

