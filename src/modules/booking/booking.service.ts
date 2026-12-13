import { createHash } from "node:crypto";
import type { ObjectId } from "mongodb";
import { dhakaDateTimeToUtc, timeToMinutes, toDhakaDateKey, weekdayOfDateKey } from "../../lib/datetime.ts";
import {
  AppError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
  ValidationError
} from "../../lib/errors.ts";
import { parseObjectId } from "../../lib/validation.ts";
import type { AuthenticatedUser } from "../../middleware/authenticate.ts";
import {
  bookingRepository,
  type AppointmentDocument,
  type AvailabilityRuleView,
  type BookingRepository
} from "./booking.model.ts";

export type BookingDependencies = {
  repository?: BookingRepository;
  now?: () => Date;
};

export type BookingOutcome = {
  data: ReturnType<typeof toAppointmentDto>;
  meta: Record<string, never>;
  replayed: boolean;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseIdempotencyKey(value: unknown): string {
  if (typeof value !== "string" || !/^[A-Za-z0-9_-]{16,64}$/.test(value.trim())) {
    throw new ValidationError(
      "Idempotency-Key header must be 16-64 characters using letters, numbers, hyphens, or underscores."
    );
  }

  return value.trim();
}

function parseDateTime(value: unknown, field: string): Date {
  if (typeof value !== "string" || Number.isNaN(Date.parse(value))) {
    throw new ValidationError(`${field} must be an ISO 8601 date-time.`);
  }

  return new Date(value);
}

function parsePolicyVersion(value: unknown): string {
  if (typeof value !== "string" || value.trim().length === 0 || value.trim().length > 32) {
    throw new ValidationError("policyVersion must be a non-empty string of at most 32 characters.");
  }

  return value.trim();
}

function hashBody(body: {
  doctorId: string;
  clinicId: string | null;
  startAt: string;
  endAt: string;
  policyVersion: string;
}): string {
  return createHash("sha256").update(JSON.stringify(body)).digest("hex");
}

/** True when the requested slot fits a rule block exactly. */
function slotMatchesRule(
  rule: AvailabilityRuleView,
  dateKey: string,
  startAt: Date,
  endAt: Date
): boolean {
  const blockStart = dhakaDateTimeToUtc(dateKey, rule.startTime);
  const startMinutes = timeToMinutes(rule.startTime);
  const rawEndMinutes = timeToMinutes(rule.endTime);
  const endMinutes = rawEndMinutes === 0 && startMinutes > 0 ? 24 * 60 : rawEndMinutes;
  const blockEnd = new Date(blockStart.getTime() + (endMinutes - startMinutes) * 60_000);

  if (endAt.getTime() - startAt.getTime() !== rule.slotDurationMinutes * 60_000) {
    return false;
  }

  if (startAt.getTime() < blockStart.getTime() || endAt.getTime() > blockEnd.getTime()) {
    return false;
  }

  const stepMs = (rule.slotDurationMinutes + Math.max(0, rule.bufferMinutes)) * 60_000;
  return (startAt.getTime() - blockStart.getTime()) % stepMs === 0;
}

export function toAppointmentDto(appointment: AppointmentDocument) {
  return {
    id: appointment._id.toHexString(),
    reference: appointment.reference,
    patientId: appointment.patientId.toHexString(),
    patientName: null,
    doctorId: appointment.doctorId.toHexString(),
    doctorName: null,
    clinicId: appointment.clinicId === null ? null : appointment.clinicId.toHexString(),
    locationType: appointment.locationType,
    location: appointment.locationSnapshot,
    startAt: appointment.startAt.toISOString(),
    endAt: appointment.endAt.toISOString(),
    localDate: appointment.localDate,
    timeZone: appointment.timeZone,
    bookingMode: appointment.bookingMode,
    status: appointment.status,
    paymentStatus: appointment.paymentStatus,
    consultationFeeMinor: appointment.consultationFeeMinor,
    policyVersion: appointment.policyVersion,
    requestedAt: appointment.requestedAt.toISOString(),
    confirmedAt: appointment.confirmedAt?.toISOString() ?? null,
    expiresAt: appointment.expiresAt?.toISOString() ?? null,
    cancelledAt: appointment.cancelledAt?.toISOString() ?? null,
    cancellationReason: appointment.cancellationReason,
    createdAt: appointment.createdAt.toISOString(),
    updatedAt: appointment.updatedAt.toISOString(),
    revision: appointment.revision
  };
}

export async function bookAppointment(
  user: AuthenticatedUser | undefined,
  idempotencyKeyHeader: unknown,
  body: unknown,
  dependencies: BookingDependencies = {}
): Promise<BookingOutcome> {
  if (user === undefined) {
    throw new UnauthorizedError();
  }

  if (user.role !== "patient") {
    throw new ForbiddenError("Only patients can book appointments.");
  }

  const repository = dependencies.repository ?? bookingRepository;
  const now = (dependencies.now ?? (() => new Date()))();
  const patientId = parseObjectId(user.id, "patientId");
  const idempotencyKey = parseIdempotencyKey(idempotencyKeyHeader);

  if (!isRecord(body)) {
    throw new ValidationError("Request body must be a JSON object.");
  }

  const doctorId = parseObjectId(body.doctorId, "doctorId");
  const clinicId =
    body.clinicId === undefined || body.clinicId === null
      ? undefined
      : parseObjectId(body.clinicId, "clinicId");
  const startAt = parseDateTime(body.startAt, "startAt");
  const endAt = parseDateTime(body.endAt, "endAt");
  // TODO(UR-POL-01): validate policyVersion against a registry. Currently
  // any non-empty string ≤ 32 chars is accepted and stored.
  const policyVersion = parsePolicyVersion(body.policyVersion);

  if (endAt.getTime() <= startAt.getTime()) {
    throw new ValidationError("endAt must be after startAt.");
  }

  if (startAt.getTime() < now.getTime()) {
    throw new ValidationError("startAt must be in the future.");
  }

  const bodyHash = hashBody({
    doctorId: doctorId.toHexString(),
    clinicId: clinicId?.toHexString() ?? null,
    startAt: startAt.toISOString(),
    endAt: endAt.toISOString(),
    policyVersion
  });

  // 1. Idempotency is checked before availability so a replay still succeeds
  // after the slot has been claimed or the doctor's state changed.
  const existing = await repository.findIdempotency(patientId, idempotencyKey);
  if (existing !== null) {
    if (existing.bodyHash !== bodyHash) {
      throw new ConflictError(
        "IDEMPOTENCY_CONFLICT",
        "This Idempotency-Key was already used with a different request.",
        "Idempotency conflict"
      );
    }

    const appointment = await repository.findAppointmentById(existing.appointmentId);
    if (appointment === null) {
      throw new ConflictError(
        "IDEMPOTENCY_CONFLICT",
        "The original appointment for this key no longer exists.",
        "Idempotency conflict"
      );
    }

    return { data: toAppointmentDto(appointment), meta: {}, replayed: true };
  }

  // 2. The doctor must be verified and active.
  const doctorLookup = await repository.findDoctorForBooking(doctorId);
  if (doctorLookup.status === "not_found") {
    throw new NotFoundError("Doctor not found.");
  }
  if (doctorLookup.status === "unavailable") {
    throw new ValidationError("Doctor is not available for booking.");
  }

  const doctor = doctorLookup.doctor;

  // 3. Resolve the practice location.
  let locationType: "clinic" | "independent";
  let locationKey: string;
  let locationSnapshot: AppointmentDocument["locationSnapshot"];

  if (clinicId !== undefined) {
    const clinic = await repository.findClinicForBooking(clinicId, doctor.id);
    if (clinic === null) {
      throw new ValidationError("Clinic is not available for this doctor.");
    }

    locationType = "clinic";
    locationKey = `clinic:${clinicId.toHexString()}`;
    locationSnapshot = {
      name: clinic.name,
      address: clinic.address,
      contactPhone: clinic.contactPhone
    };
  } else {
    const practice = doctor.independentPractice;
    if (practice === null || !practice.active) {
      throw new ValidationError("clinicId is required for this doctor.");
    }

    locationType = "independent";
    locationKey = `independent:${doctor.id.toHexString()}`;
    locationSnapshot = {
      name: practice.name,
      address: practice.address,
      contactPhone: practice.contactPhone
    };
  }

  // 4. Re-derive the slot from the doctor's rules - never trust client times.
  const localDate = toDhakaDateKey(startAt);
  const weekday = weekdayOfDateKey(localDate);
  const rules = await repository.listAvailabilityRules(doctor.id, locationKey, weekday);

  if (!rules.some((rule) => slotMatchesRule(rule, localDate, startAt, endAt))) {
    throw new ValidationError("The selected time does not match the doctor's availability.");
  }

  if (await repository.hasBlockedException(doctor.id, startAt, endAt)) {
    throw new ValidationError("The selected time is blocked by the doctor.");
  }

  // 5. One active appointment per patient at a time.
  if (await repository.hasPatientOverlap(patientId, startAt, endAt)) {
    throw new ConflictError(
      "DUPLICATE_BOOKING",
      "You already have an appointment at this time.",
      "Duplicate booking"
    );
  }

  // 6. Approval requests need an expiry.
  const status = doctor.bookingMode === "instant" ? "confirmed" : "pending_approval";
  let expiresAt: Date | null = null;

  if (status === "pending_approval") {
    // TODO(UR-BOK-01): expiry policy is not approved. Using the workflow
    // proposal: 12 hours or 2 hours before startAt, whichever is earlier.
    const proposedExpiry = Math.min(
      now.getTime() + 12 * 60 * 60 * 1000,
      startAt.getTime() - 2 * 60 * 60 * 1000
    );

    if (proposedExpiry <= now.getTime()) {
      throw new AppError(
        "BOOKING_WINDOW_CLOSED",
        "Approval requests are not accepted this close to the appointment.",
        422,
        "Booking window closed"
      );
    }

    expiresAt = new Date(proposedExpiry);
  }

  const slotKey = `${doctor.id.toHexString()}:${startAt.toISOString()}/${endAt.toISOString()}`;

  const result = await repository.createBooking({
    patientId,
    doctorId: doctor.id,
    clinicId: clinicId ?? null,
    locationType,
    locationKey,
    locationSnapshot,
    slotKey,
    startAt,
    endAt,
    localDate,
    bookingMode: doctor.bookingMode,
    status,
    expiresAt,
    consultationFeeMinor: doctor.consultationFeeMinor,
    policyVersion,
    idempotencyKey,
    bodyHash,
    now
  });

  if (result.status === "slot_taken") {
    throw new ConflictError(
      "SLOT_TAKEN",
      "That time was just taken. Choose another slot.",
      "Slot taken"
    );
  }

  if (result.status === "idempotency_conflict") {
    throw new ConflictError(
      "IDEMPOTENCY_CONFLICT",
      "This Idempotency-Key was already used with a different request.",
      "Idempotency conflict"
    );
  }

  if (result.status === "idempotency_replay") {
    const appointment = await repository.findAppointmentById(result.appointmentId);
    if (appointment === null) {
      throw new ConflictError(
        "IDEMPOTENCY_CONFLICT",
        "The original appointment for this key no longer exists.",
        "Idempotency conflict"
      );
    }

    return { data: toAppointmentDto(appointment), meta: {}, replayed: true };
  }

  return { data: toAppointmentDto(result.appointment), meta: {}, replayed: false };
}
