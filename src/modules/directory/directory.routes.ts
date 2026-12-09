import { Router } from "express";
import { directoryController } from "./directory.controller.ts";

export const specialtiesRouter = Router();

specialtiesRouter.get("/", directoryController.listSpecialties);
specialtiesRouter.get("/:slug", directoryController.getSpecialty);
