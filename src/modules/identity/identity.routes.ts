import { Router } from "express";
import { identityController } from "./identity.controller.ts";

export const identityRouter = Router();

identityRouter.get("/me", identityController.me);
