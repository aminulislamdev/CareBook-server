import { Router } from "express";
import { clinicsController } from "./clinics.controller.ts";

export const clinicsRouter = Router();

// Future /me routes must be registered before /:slug so "me" is not treated as a slug.
clinicsRouter.get("/", clinicsController.listClinics);
clinicsRouter.get("/:slug", clinicsController.getClinic);
