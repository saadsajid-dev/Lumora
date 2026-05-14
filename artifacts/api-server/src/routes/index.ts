import { Router, type IRouter } from "express";
import healthRouter from "./health";
import toursRouter from "./tours";
import storageRouter from "./storage";

const router: IRouter = Router();

router.use(healthRouter);
router.use(toursRouter);
router.use(storageRouter);

export default router;
