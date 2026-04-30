import { Router, type IRouter } from "express";
import healthRouter from "./health";
import authRouter from "./auth";
import documentsRouter from "./documents";
import chatRouter from "./chat";
import dashboardRouter from "./dashboard";
import logsRouter from "./logs";

const router: IRouter = Router();

router.use(healthRouter);
router.use(authRouter);
router.use(documentsRouter);
router.use(chatRouter);
router.use(dashboardRouter);
router.use(logsRouter);

export default router;
