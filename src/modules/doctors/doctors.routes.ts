import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.ts";
import { doctorsController } from "./doctors.controller.ts";

export const doctorsRouter = Router();

// Static /me routes must be registered before /:doctorId.
doctorsRouter.get("/me/specialties", authenticate, doctorsController.getMySpecialties);
doctorsRouter.put("/me/specialties", authenticate, doctorsController.replaceMySpecialties);
doctorsRouter.get("/me/verification", authenticate, doctorsController.getMyVerification);
doctorsRouter.post("/me/verification", authenticate, doctorsController.submitMyVerification);
doctorsRouter.get("/me", authenticate, doctorsController.getMe);
doctorsRouter.patch("/me", authenticate, doctorsController.updateMe);

doctorsRouter.get("/", doctorsController.searchDoctors);
doctorsRouter.get("/:doctorId/availability", doctorsController.getDoctorAvailability);
doctorsRouter.get("/:doctorId", doctorsController.getPublicDoctor);
