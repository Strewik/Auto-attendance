import { Router } from "express";
import * as ctrl from "../controllers/members.controller";
import { validate } from "../middleware/validate";
import { asyncHandler } from "../middleware/asyncHandler";
import { createMemberBody, updateMemberBody, listMembersQuery } from "../validators/members.schema";
import { z } from "zod";
import { objectId } from "../validators/common.schema";

const router = Router();

router.post("/", validate({ body: createMemberBody }), asyncHandler(ctrl.create));
router.get("/", validate({ query: listMembersQuery }), asyncHandler(ctrl.list));
router.get("/:id", validate({ params: z.object({ id: objectId }) }), asyncHandler(ctrl.get));
router.patch("/:id", validate({ params: z.object({ id: objectId }), body: updateMemberBody }), asyncHandler(ctrl.update));
router.delete("/:id", validate({ params: z.object({ id: objectId }) }), asyncHandler(ctrl.remove));

export default router;

