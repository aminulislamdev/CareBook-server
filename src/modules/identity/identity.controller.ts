import type { Request, Response } from "express";
import { sendSuccess } from "../../lib/api-response.ts";
import { asyncHandler } from "../../lib/async-handler.ts";
import { getCurrentUserProfile } from "./identity.service.ts";

export const identityController = {
  me: asyncHandler(async (req: Request, res: Response) => {
    const result = await getCurrentUserProfile(req.headers);
    sendSuccess(req, res, result.data, result.meta);
  })
};
