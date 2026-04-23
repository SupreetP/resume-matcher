import { Router, type IRouter } from "express";
import healthRouter from "./health";
import tailorRouter from "./tailor";

const router: IRouter = Router();

router.use(healthRouter);
router.use(tailorRouter);

export default router;
