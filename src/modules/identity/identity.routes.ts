import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.ts";
import { identityController } from "./identity.controller.ts";

export const identityRouter = Router();

identityRouter.get("/me", authenticate, identityController.me);
