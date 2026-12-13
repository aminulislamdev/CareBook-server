import { Router } from "express";
import { bookingRouter } from "../modules/booking/booking.routes.ts";
import { clinicsRouter } from "../modules/clinics/clinics.routes.ts";
import { specialtiesRouter } from "../modules/directory/directory.routes.ts";
import { doctorsRouter } from "../modules/doctors/doctors.routes.ts";
import { identityRouter } from "../modules/identity/identity.routes.ts";
import { notificationsRouter } from "../modules/notifications/routes.ts";
import { operationsRouter } from "../modules/operations/routes.ts";
import { patientsRouter } from "../modules/patients/routes.ts";
import { schedulingRouter } from "../modules/scheduling/routes.ts";

export const apiRouter = Router();

apiRouter.use("/auth", identityRouter);
apiRouter.use("/patients", patientsRouter);
// Self-scoped doctor routes are mounted before the public /doctors router.
apiRouter.use("/doctors/me", schedulingRouter);
apiRouter.use("/doctors", doctorsRouter);
apiRouter.use("/clinics", clinicsRouter);
apiRouter.use("/specialties", specialtiesRouter);
apiRouter.use("/appointments", bookingRouter);
apiRouter.use("/notifications", notificationsRouter);
apiRouter.use("/admin", operationsRouter);
