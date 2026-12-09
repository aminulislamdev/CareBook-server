import type { Request, Response } from "express";
import { sendSuccess } from "../../lib/api-response.ts";
import { asyncHandler } from "../../lib/async-handler.ts";
import { getPublicDoctor, searchDoctors } from "./doctors.service.ts";

export const doctorsController = {
  searchDoctors: asyncHandler(async (req: Request, res: Response) => {
    const result = await searchDoctors(req.query as Record<string, unknown>);
    sendSuccess(req, res, result.data, result.meta);
  }),

  getPublicDoctor: asyncHandler(async (req: Request, res: Response) => {
    const result = await getPublicDoctor(req.params.doctorId);
    sendSuccess(req, res, result.data, result.meta);
  })
};
