import { Router, type IRouter } from "express";
import healthRouter from "./health";
import toursRouter from "./tours";
import storageRouter from "./storage";
import authRouter from "./auth";
import libraryRouter from "./library";

const router: IRouter = Router();

router.use(healthRouter);
router.use(authRouter);
router.use(libraryRouter);
router.use(toursRouter);
router.use(storageRouter);

export default router;
