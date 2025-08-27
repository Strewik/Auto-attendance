import { Router } from "express";
import * as ctrl from "../controllers/groups.controller";
import { validate } from "../middleware/validate";
import { asyncHandler } from "../middleware/asyncHandler";
import { createGroupBody, updateGroupBody, listGroupsQuery } from "../validators/groups.schema";
import { z } from "zod";
import { objectId } from "../validators/common.schema";

const router = Router();

router.post("/", validate({ body: createGroupBody }), asyncHandler(ctrl.create));
router.get("/", validate({ query: listGroupsQuery }), asyncHandler(ctrl.list));
router.get("/:id", validate({ params: z.object({ id: objectId }) }), asyncHandler(ctrl.get));
router.patch("/:id", validate({ params: z.object({ id: objectId }), body: updateGroupBody }), asyncHandler(ctrl.update));
router.delete("/:id", validate({ params: z.object({ id: objectId }) }), asyncHandler(ctrl.remove));

export default router;

