import { Router } from "express";
import { doctorsController } from "./doctors.controller.ts";

export const doctorsRouter = Router();

// /doctors/me is owned by the scheduling/self routes, mounted before this router.
doctorsRouter.get("/", doctorsController.searchDoctors);
doctorsRouter.get("/:doctorId/availability", doctorsController.getDoctorAvailability);
doctorsRouter.get("/:doctorId", doctorsController.getPublicDoctor);
