import { Router } from "express";
import groups from "./groups.routes";
import members from "./members.routes";
import sheets from "./sheets.routes";
import frontendRoutes from "./frontend.routes";

const router = Router();

router.use("/groups", groups);
router.use("/members", members);
router.use("/sheets", sheets);
router.use("/fe", frontendRoutes);

export default router;

