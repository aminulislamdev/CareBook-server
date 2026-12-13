import assert from "node:assert/strict";
import test from "node:test";
import { ObjectId } from "mongodb";
import { AppError, ForbiddenError, ValidationError } from "../src/lib/errors.ts";
import type { AuthenticatedUser } from "../src/middleware/authenticate.ts";
import type {
  AppointmentDocument,
  BookingRepository,
  CreateBookingInput
} from "../src/modules/booking/booking.model.ts";
import { bookAppointment } from "../src/modules/booking/booking.service.ts";

const patientId = new ObjectId();
const doctorId = new ObjectId();

const now = new Date("2026-12-13T06:00:00.000Z"); // Sunday
const startAt = new Date("2027-01-04T03:00:00.000Z"); // Monday 09:00 Asia/Dhaka
const endAt = new Date("2027-01-04T03:20:00.000Z");

const patientUser: AuthenticatedUser = {
  id: patientId.toHexString(),
  role: "patient",
  status: "active",
  clinicId: null,
  verificationState: "not_submitted"
};

const validBody = {
  doctorId: doctorId.toHexString(),
  startAt: startAt.toISOString(),
  endAt: endAt.toISOString(),
  policyVersion: "v1"
};

const idempotencyKey = "test-key-0000000001";

const doctor = {
  id: doctorId,
  displayName: "Dr. Test",
  bookingMode: "instant" as const,
  consultationFeeMinor: 100000,
  independentPractice: {
    name: "Test Chamber",
    address: {
      line1: "House 1",
      area: "Dhanmondi",
      city: "Dhaka",
      district: "Dhaka",
      postalCode: "1205"
    },
    contactPhone: "+8801700000001",
    active: true
  }
};

function createAppointment(overrides: Partial<AppointmentDocument> = {}): AppointmentDocument {
  return {
    _id: new ObjectId(),
    reference: "FCB-2027-000001",
    idempotencyKey,
    patientId,
    doctorId,
    clinicId: null,
    locationType: "independent",
    locationSnapshot: {
      name: "Test Chamber",
      address: {
        line1: "House 1",
        area: "Dhanmondi",
        city: "Dhaka",
        district: "Dhaka",
        postalCode: "1205"
      },
      contactPhone: "+8801700000001"
    },
    slotKey: `${doctorId.toHexString()}:${startAt.toISOString()}/${endAt.toISOString()}`,
    startAt,
    endAt,
    localDate: "2027-01-04",
    timeZone: "Asia/Dhaka",
    bookingMode: "instant",
    status: "confirmed",
    paymentStatus: "not_recorded",
    consultationFeeMinor: 100000,
    policyVersion: "v1",
    requestedAt: now,
    confirmedAt: now,
    expiresAt: null,
    cancelledAt: null,
    cancelledBy: null,
    cancellationReason: null,
    completedAt: null,
    noShowAt: null,
    rescheduledFromId: null,
    rescheduledToId: null,
    createdBy: patientId,
    createdAt: now,
    updatedAt: now,
    revision: 1,
    ...overrides
  };
}

function createRepository(overrides: Partial<BookingRepository> = {}): BookingRepository {
  return {
    findIdempotency: async () => null,
    findAppointmentById: async () => null,
    findDoctorForBooking: async () => ({ status: "ok", doctor }),
    findClinicForBooking: async () => null,
    listAvailabilityRules: async () => [
      { startTime: "09:00", endTime: "13:00", slotDurationMinutes: 20, bufferMinutes: 0 }
    ],
    hasBlockedException: async () => false,
    hasPatientOverlap: async () => false,
    createBooking: async () => ({ status: "created", appointment: createAppointment() }),
    ...overrides
  };
}

function rejectsWithCode(promise: Promise<unknown>, code: string, status?: number) {
  return assert.rejects(
    promise,
    (error: unknown) =>
      error instanceof AppError &&
      error.code === code &&
      (status === undefined || error.status === status)
  );
}

test("instant booking returns a confirmed appointment", async () => {
  const result = await bookAppointment(patientUser, idempotencyKey, validBody, {
    repository: createRepository(),
    now: () => now
  });

  assert.equal(result.replayed, false);
  assert.equal(result.data.status, "confirmed");
  assert.equal(result.data.bookingMode, "instant");
  assert.equal(result.data.expiresAt, null);
});

test("approval booking returns pending_approval with an expiry", async () => {
  const repository = createRepository({
    findDoctorForBooking: async () => ({
      status: "ok",
      doctor: { ...doctor, bookingMode: "approval" }
    }),
    createBooking: async () =>
      ({
        status: "created",
        appointment: createAppointment({
          bookingMode: "approval",
          status: "pending_approval",
          confirmedAt: null,
          expiresAt: new Date(now.getTime() + 12 * 60 * 60 * 1000)
        })
      })
  });

  const result = await bookAppointment(patientUser, idempotencyKey, validBody, {
    repository,
    now: () => now
  });

  assert.equal(result.data.status, "pending_approval");
  assert.equal(result.data.expiresAt, new Date(now.getTime() + 12 * 60 * 60 * 1000).toISOString());
});

test("the same key and body return the original appointment", async () => {
  let capturedHash = "";
  const original = createAppointment();

  await bookAppointment(patientUser, idempotencyKey, validBody, {
    repository: createRepository({
      createBooking: async (input: CreateBookingInput) => {
        capturedHash = input.bodyHash;
        return { status: "created", appointment: original };
      }
    }),
    now: () => now
  });

  let createCalled = false;
  const replay = await bookAppointment(patientUser, idempotencyKey, validBody, {
    repository: createRepository({
      findIdempotency: async () => ({
        _id: `${patientId.toHexString()}:${idempotencyKey}`,
        key: idempotencyKey,
        patientId,
        bodyHash: capturedHash,
        appointmentId: original._id,
        createdAt: now,
        expiresAt: new Date(now.getTime() + 24 * 60 * 60 * 1000)
      }),
      findAppointmentById: async () => original,
      createBooking: async () => {
        createCalled = true;
        return { status: "slot_taken" };
      }
    }),
    now: () => now
  });

  assert.equal(replay.replayed, true);
  assert.equal(replay.data.id, original._id.toHexString());
  assert.equal(createCalled, false);
});

test("the same key with a different body is rejected", async () => {
  await rejectsWithCode(
    bookAppointment(patientUser, idempotencyKey, validBody, {
      repository: createRepository({
        findIdempotency: async () => ({
          _id: "record",
          key: idempotencyKey,
          patientId,
          bodyHash: "different-hash",
          appointmentId: new ObjectId(),
          createdAt: now,
          expiresAt: now
        })
      }),
      now: () => now
    }),
    "IDEMPOTENCY_CONFLICT",
    409
  );
});

test("an already claimed slot is rejected", async () => {
  await rejectsWithCode(
    bookAppointment(patientUser, idempotencyKey, validBody, {
      repository: createRepository({ createBooking: async () => ({ status: "slot_taken" }) }),
      now: () => now
    }),
    "SLOT_TAKEN",
    409
  );
});

test("a time outside the availability rules is rejected", async () => {
  await assert.rejects(
    bookAppointment(patientUser, idempotencyKey, validBody, {
      repository: createRepository({
        listAvailabilityRules: async () => [
          { startTime: "10:00", endTime: "13:00", slotDurationMinutes: 20, bufferMinutes: 0 }
        ]
      }),
      now: () => now
    }),
    (error: unknown) => error instanceof ValidationError
  );
});

test("a past start time is rejected", async () => {
  await assert.rejects(
    bookAppointment(
      patientUser,
      idempotencyKey,
      { ...validBody, startAt: new Date(now.getTime() - 60_000).toISOString(), endAt: now.toISOString() },
      { repository: createRepository(), now: () => now }
    ),
    (error: unknown) => error instanceof ValidationError
  );
});

test("a non-patient role is rejected", async () => {
  await assert.rejects(
    bookAppointment({ ...patientUser, role: "doctor" }, idempotencyKey, validBody, {
      repository: createRepository(),
      now: () => now
    }),
    (error: unknown) => error instanceof ForbiddenError
  );
});

test("an unavailable doctor is rejected", async () => {
  await assert.rejects(
    bookAppointment(patientUser, idempotencyKey, validBody, {
      repository: createRepository({
        findDoctorForBooking: async () => ({ status: "unavailable" })
      }),
      now: () => now
    }),
    (error: unknown) => error instanceof ValidationError
  );
});

test("an overlapping patient appointment is rejected", async () => {
  await rejectsWithCode(
    bookAppointment(patientUser, idempotencyKey, validBody, {
      repository: createRepository({ hasPatientOverlap: async () => true }),
      now: () => now
    }),
    "DUPLICATE_BOOKING",
    409
  );
});

test("a missing Idempotency-Key is rejected", async () => {
  await assert.rejects(
    bookAppointment(patientUser, undefined, validBody, {
      repository: createRepository(),
      now: () => now
    }),
    (error: unknown) => error instanceof ValidationError
  );
});

