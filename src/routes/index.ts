import { Router } from "express";
import { bookingRouter } from "../modules/booking/routes.ts";
import { clinicsRouter } from "../modules/clinics/routes.ts";
import { discoveryRouter, specialtiesRouter } from "../modules/directory/routes.ts";
import { doctorsRouter } from "../modules/doctors/routes.ts";
import { identityRouter } from "../modules/identity/routes.ts";
import { notificationsRouter } from "../modules/notifications/routes.ts";
import { operationsRouter } from "../modules/operations/routes.ts";
import { patientsRouter } from "../modules/patients/routes.ts";
import { schedulingRouter } from "../modules/scheduling/routes.ts";

export const apiRouter = Router();

apiRouter.use("/auth", identityRouter);
apiRouter.use("/patients", patientsRouter);
apiRouter.use("/doctors", doctorsRouter);
// Scheduling is nested under the doctor's own scope: /doctors/me/availability.
apiRouter.use("/doctors/me", schedulingRouter);
// Public discovery shares /doctors; the doctor self-router is mounted first.
apiRouter.use("/doctors", discoveryRouter);
apiRouter.use("/clinics", clinicsRouter);
apiRouter.use("/specialties", specialtiesRouter);
apiRouter.use("/appointments", bookingRouter);
apiRouter.use("/notifications", notificationsRouter);
apiRouter.use("/admin", operationsRouter);
