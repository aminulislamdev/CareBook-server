import { Router } from "express";
import { adminRouter } from "../modules/admin/routes.js";
import { appointmentsRouter } from "../modules/appointments/routes.js";
import { authRouter } from "../modules/auth/routes.js";
import { availabilityRouter } from "../modules/availability/routes.js";
import { clinicsRouter } from "../modules/clinics/routes.js";
import { discoveryRouter } from "../modules/discovery/routes.js";
import { doctorsRouter } from "../modules/doctors/routes.js";
import { notificationsRouter } from "../modules/notifications/routes.js";
import { patientsRouter } from "../modules/patients/routes.js";
import { specialtiesRouter } from "../modules/specialties/routes.js";

export const apiRouter = Router();

apiRouter.use("/auth", authRouter);
apiRouter.use("/patients", patientsRouter);
apiRouter.use("/doctors", doctorsRouter);
// Availability is nested under the doctor's own scope: /doctors/me/availability.
apiRouter.use("/doctors/me", availabilityRouter);
// Public discovery shares /doctors; the doctor self-router is mounted first.
apiRouter.use("/doctors", discoveryRouter);
apiRouter.use("/clinics", clinicsRouter);
apiRouter.use("/specialties", specialtiesRouter);
apiRouter.use("/appointments", appointmentsRouter);
apiRouter.use("/notifications", notificationsRouter);
apiRouter.use("/admin", adminRouter);
