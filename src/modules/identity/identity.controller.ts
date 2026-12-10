import type { Request, Response } from "express";
import { sendSuccess } from "../../lib/api-response.ts";
import { asyncHandler } from "../../lib/async-handler.ts";
import { toUserProfileDto } from "./identity.service.ts";

export const identityController = {
  me: asyncHandler(async (req: Request, res: Response) => {
    const data = toUserProfileDto(req.user);
    sendSuccess(req, res, data, {});
  })
};
