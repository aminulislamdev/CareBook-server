import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.ts";
import { bookingController } from "./booking.controller.ts";

export const bookingRouter = Router();

bookingRouter.post("/", authenticate, bookingController.create);
