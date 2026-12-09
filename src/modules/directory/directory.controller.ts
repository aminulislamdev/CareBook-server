import type { Request, Response } from "express";
import { sendSuccess } from "../../lib/api-response.ts";
import { asyncHandler } from "../../lib/async-handler.ts";
import { getSpecialtyBySlug, listSpecialties } from "./directory.service.ts";

export const directoryController = {
  listSpecialties: asyncHandler(async (req: Request, res: Response) => {
    const result = await listSpecialties(req.query as Record<string, unknown>);
    sendSuccess(req, res, result.data, result.meta);
  }),

  getSpecialty: asyncHandler(async (req: Request, res: Response) => {
    const result = await getSpecialtyBySlug(req.params.slug);
    sendSuccess(req, res, result.data, result.meta);
  })
};
