import type { Request, Response } from "express";
import { sendSuccess } from "../../lib/api-response.ts";
import { asyncHandler } from "../../lib/async-handler.ts";
import { getClinicBySlug, listClinics } from "./clinics.service.ts";

export const clinicsController = {
  listClinics: asyncHandler(async (req: Request, res: Response) => {
    const result = await listClinics(req.query as Record<string, unknown>);
    sendSuccess(req, res, result.data, result.meta);
  }),

  getClinic: asyncHandler(async (req: Request, res: Response) => {
    const result = await getClinicBySlug(req.params.slug);
    sendSuccess(req, res, result.data, result.meta);
  })
};
