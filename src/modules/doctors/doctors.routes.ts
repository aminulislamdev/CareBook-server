import { Router } from "express";
import { doctorsController } from "./doctors.controller.ts";

export const doctorsRouter = Router();

// /doctors/me is owned by the scheduling/self routes, mounted before this router.
// Register static paths before /:doctorId if any are added here later.
doctorsRouter.get("/:doctorId", doctorsController.getPublicDoctor);
