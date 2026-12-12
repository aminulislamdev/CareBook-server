import type { Request, Response } from "express";
import { sendSuccess } from "../../lib/api-response.ts";
import { asyncHandler } from "../../lib/async-handler.ts";
import { getDoctorAvailability, getMyDoctorProfile, getMySpecialties, getMyVerification, getPublicDoctor, replaceMySpecialties, searchDoctors, submitMyVerification, updateMyDoctorProfile } from "./doctors.service.ts";

export const doctorsController = {
  searchDoctors: asyncHandler(async (req: Request, res: Response) => {
    const result = await searchDoctors(req.query as Record<string, unknown>);
    sendSuccess(req, res, result.data, result.meta);
  }),

  getPublicDoctor: asyncHandler(async (req: Request, res: Response) => {
    const result = await getPublicDoctor(req.params.doctorId);
    sendSuccess(req, res, result.data, result.meta);
  }),

  getDoctorAvailability: asyncHandler(async (req: Request, res: Response) => {
    const result = await getDoctorAvailability(
      req.params.doctorId,
      req.query as Record<string, unknown>
    );
    sendSuccess(req, res, result.data, result.meta);
  }),

  updateMe: asyncHandler(async (req: Request, res: Response) => {
    const result = await updateMyDoctorProfile(req.user, req.body);
    sendSuccess(req, res, result.data, result.meta);
  }),

  getMe: asyncHandler(async (req: Request, res: Response) => {
    const result = await getMyDoctorProfile(req.user);
    sendSuccess(req, res, result.data, result.meta);
  }),

  getMySpecialties: asyncHandler(async (req: Request, res: Response) => {
    const result = await getMySpecialties(req.user);
    sendSuccess(req, res, result.data, result.meta);
  }),

  replaceMySpecialties: asyncHandler(async (req: Request, res: Response) => {
    const result = await replaceMySpecialties(req.user, req.body);
    sendSuccess(req, res, result.data, result.meta);
  }),

  getMyVerification: asyncHandler(async (req: Request, res: Response) => {
    const result = await getMyVerification(req.user);
    sendSuccess(req, res, result.data, result.meta);
  }),

  submitMyVerification: asyncHandler(async (req: Request, res: Response) => {
    const result = await submitMyVerification(req.user, req.body);
    sendSuccess(req, res, result.data, result.meta, 201);
  })
};
