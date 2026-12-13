import { ObjectId, type Collection, type Db } from "mongodb";
import { connectDb, getDb } from "../../database/mongo-client.ts";

export type BookingMode = "instant" | "approval";

export type AppointmentStatus =
  | "pending_approval"
  | "confirmed"
  | "declined"
  | "expired"
  | "cancelled_patient"
  | "cancelled_provider"
  | "completed"
  | "no_show"
  | "rescheduled";

export type PaymentStatus = "not_recorded" | "pending_at_clinic" | "paid_at_clinic" | "waived";

export type Address = {
  line1: string;
  area: string;
  city: string;
  district: string;
  postalCode: string | null;
};

export type LocationSnapshot = {
  name: string;
  address: Address;
  contactPhone: string;
};

export type AppointmentDocument = {
  _id: ObjectId;
  reference: string;
  idempotencyKey: string;
  patientId: ObjectId;
  doctorId: ObjectId;
  clinicId: ObjectId | null;
  locationType: "clinic" | "independent";
  locationSnapshot: LocationSnapshot;
  slotKey: string;
  startAt: Date;
  endAt: Date;
  localDate: string;
  timeZone: "Asia/Dhaka";
  bookingMode: BookingMode;
  status: AppointmentStatus;
  paymentStatus: PaymentStatus;
  consultationFeeMinor: number | null;
  policyVersion: string;
  requestedAt: Date;
  confirmedAt: Date | null;
  expiresAt: Date | null;
  cancelledAt: Date | null;
  cancelledBy: ObjectId | null;
  cancellationReason: string | null;
  completedAt: Date | null;
  noShowAt: Date | null;
  rescheduledFromId: ObjectId | null;
  rescheduledToId: ObjectId | null;
  createdBy: ObjectId;
  createdAt: Date;
  updatedAt: Date;
  revision: number;
};

export type SlotReservationDocument = {
  _id: string;
  doctorId: ObjectId;
  locationKey: string;
  startAt: Date;
  endAt: Date;
  appointmentId: ObjectId;
  state: "held" | "confirmed";
  expiresAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

export type IdempotencyRecord = {
  _id: string;
  key: string;
  patientId: ObjectId;
  bodyHash: string;
  appointmentId: ObjectId;
  createdAt: Date;
  expiresAt: Date;
};

export type BookingDoctor = {
  id: ObjectId;
  displayName: string;
  bookingMode: BookingMode;
  consultationFeeMinor: number | null;
  independentPractice: {
    name: string;
    address: Address;
    contactPhone: string;
    active: boolean;
  } | null;
};

export type DoctorLookup =
  | { status: "ok"; doctor: BookingDoctor }
  | { status: "not_found" }
  | { status: "unavailable" };

export type BookingClinic = {
  id: ObjectId;
  name: string;
  address: Address;
  contactPhone: string;
};

export type AvailabilityRuleView = {
  startTime: string;
  endTime: string;
  slotDurationMinutes: number;
  bufferMinutes: number;
};

export type CreateBookingInput = {
  patientId: ObjectId;
  doctorId: ObjectId;
  clinicId: ObjectId | null;
  locationType: "clinic" | "independent";
  locationKey: string;
  locationSnapshot: LocationSnapshot;
  slotKey: string;
  startAt: Date;
  endAt: Date;
  localDate: string;
  bookingMode: BookingMode;
  status: "confirmed" | "pending_approval";
  expiresAt: Date | null;
  consultationFeeMinor: number | null;
  policyVersion: string;
  idempotencyKey: string;
  bodyHash: string;
  now: Date;
};

export type CreateBookingResult =
  | { status: "created"; appointment: AppointmentDocument }
  | { status: "slot_taken" }
  | { status: "idempotency_conflict" }
  | { status: "idempotency_replay"; appointmentId: ObjectId };

export type BookingRepository = {
  findIdempotency(patientId: ObjectId, key: string): Promise<IdempotencyRecord | null>;
  findAppointmentById(id: ObjectId): Promise<AppointmentDocument | null>;
  findDoctorForBooking(doctorId: ObjectId): Promise<DoctorLookup>;
  findClinicForBooking(clinicId: ObjectId, doctorId: ObjectId): Promise<BookingClinic | null>;
  listAvailabilityRules(
    doctorId: ObjectId,
    locationKey: string,
    weekday: number
  ): Promise<AvailabilityRuleView[]>;
  hasBlockedException(doctorId: ObjectId, startAt: Date, endAt: Date): Promise<boolean>;
  hasPatientOverlap(patientId: ObjectId, startAt: Date, endAt: Date): Promise<boolean>;
  createBooking(input: CreateBookingInput): Promise<CreateBookingResult>;
};

type DoctorProfileView = {
  _id: ObjectId;
  displayName: string;
  defaultBookingMode: BookingMode;
  consultationFeeMinor: number | null;
  verificationStatus: string;
  independentPractice: BookingDoctor["independentPractice"];
};

class SlotTakenError extends Error {}
class IdempotencyTakenError extends Error {}

function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === 11000
  );
}

async function appointmentsCollection(db: Db): Promise<Collection<AppointmentDocument>> {
  return db.collection<AppointmentDocument>("appointments");
}

export const bookingRepository: BookingRepository = {
  async findIdempotency(patientId, key) {
    const db = await getDb();
    return db
      .collection<IdempotencyRecord>("idempotencyKeys")
      .findOne({ _id: `${patientId.toHexString()}:${key}` });
  },

  async findAppointmentById(id) {
    const db = await getDb();
    return (await appointmentsCollection(db)).findOne({ _id: id });
  },

  async findDoctorForBooking(doctorId) {
    const db = await getDb();

    const profile = await db
      .collection<DoctorProfileView>("doctorProfiles")
      .findOne({ _id: doctorId });

    if (profile === null) {
      return { status: "not_found" };
    }

    const account = await db
      .collection<{
        _id: string;
        role?: string;
        status?: string;
        verificationState?: string;
      }>("user_profiles")
      .findOne(
        { _id: doctorId.toHexString() },
        { projection: { role: 1, status: 1, verificationState: 1 } }
      );

    const isAvailable =
      account !== null &&
      account.role === "doctor" &&
      account.status === "active" &&
      account.verificationState === "verified" &&
      profile.verificationStatus === "verified";

    if (!isAvailable) {
      return { status: "unavailable" };
    }

    return {
      status: "ok",
      doctor: {
        id: profile._id,
        displayName: profile.displayName,
        bookingMode: profile.defaultBookingMode,
        consultationFeeMinor: profile.consultationFeeMinor,
        independentPractice: profile.independentPractice
      }
    };
  },

  async findClinicForBooking(clinicId, doctorId) {
    const db = await getDb();

    const membership = await db
      .collection("clinicMemberships")
      .findOne({ clinicId, userId: doctorId, status: "active" });

    if (membership === null) {
      return null;
    }

    const clinic = await db
      .collection("clinics")
      .findOne({ _id: clinicId, status: "active" });

    if (clinic === null) {
      return null;
    }

    return {
      id: clinicId,
      name: String(clinic.name),
      address: clinic.address as Address,
      contactPhone: String((clinic.contact as { phone?: unknown } | undefined)?.phone ?? "")
    };
  },

  async listAvailabilityRules(doctorId, locationKey, weekday) {
    const db = await getDb();
    return db
      .collection<AvailabilityRuleView>("doctorAvailability")
      .find(
        { doctorId, locationKey, weekday, active: true },
        {
          projection: {
            startTime: 1,
            endTime: 1,
            slotDurationMinutes: 1,
            bufferMinutes: 1
          }
        }
      )
      .toArray();
  },

  async hasBlockedException(doctorId, startAt, endAt) {
    const db = await getDb();
    const count = await db
      .collection("blockedDates")
      .countDocuments({ doctorId, startAt: { $lt: endAt }, endAt: { $gt: startAt } });
    return count > 0;
  },

  async hasPatientOverlap(patientId, startAt, endAt) {
    const db = await getDb();
    const count = await db.collection("appointments").countDocuments({
      patientId,
      status: { $in: ["pending_approval", "confirmed"] },
      startAt: { $lt: endAt },
      endAt: { $gt: startAt }
    });
    return count > 0;
  },

  async createBooking(input) {
    const [db, client] = await Promise.all([getDb(), connectDb()]);
    const session = client.startSession();
    const appointmentId = new ObjectId();

    try {
      await session.withTransaction(async () => {
        // 1. Claim the slot. `_id` is the slot key, so a duplicate is impossible.
        try {
          await db.collection<SlotReservationDocument>("slotReservations").insertOne(
            {
              _id: input.slotKey,
              doctorId: input.doctorId,
              locationKey: input.locationKey,
              startAt: input.startAt,
              endAt: input.endAt,
              appointmentId,
              state: input.status === "pending_approval" ? "held" : "confirmed",
              expiresAt: input.expiresAt,
              createdAt: input.now,
              updatedAt: input.now
            },
            { session }
          );
        } catch (error) {
          if (isDuplicateKeyError(error)) {
            throw new SlotTakenError();
          }
          throw error;
        }

        // 2. Generate the human reference atomically.
        const year = input.localDate.slice(0, 4);
        const counter = await db
          .collection<{ _id: string; seq: number }>("counters")
          .findOneAndUpdate(
            { _id: `appointment-reference-${year}` },
            { $inc: { seq: 1 } },
            { upsert: true, returnDocument: "after", session }
          );

        const sequence = counter?.seq ?? 1;
        const reference = `FCB-${year}-${String(sequence).padStart(6, "0")}`;

        // 3. Create the appointment.
        const appointment: AppointmentDocument = {
          _id: appointmentId,
          reference,
          idempotencyKey: input.idempotencyKey,
          patientId: input.patientId,
          doctorId: input.doctorId,
          clinicId: input.clinicId,
          locationType: input.locationType,
          locationSnapshot: input.locationSnapshot,
          slotKey: input.slotKey,
          startAt: input.startAt,
          endAt: input.endAt,
          localDate: input.localDate,
          timeZone: "Asia/Dhaka",
          bookingMode: input.bookingMode,
          status: input.status,
          paymentStatus: "not_recorded",
          consultationFeeMinor: input.consultationFeeMinor,
          policyVersion: input.policyVersion,
          requestedAt: input.now,
          confirmedAt: input.status === "confirmed" ? input.now : null,
          expiresAt: input.expiresAt,
          cancelledAt: null,
          cancelledBy: null,
          cancellationReason: null,
          completedAt: null,
          noShowAt: null,
          rescheduledFromId: null,
          rescheduledToId: null,
          createdBy: input.patientId,
          createdAt: input.now,
          updatedAt: input.now,
          revision: 1
        };

        await (await appointmentsCollection(db)).insertOne(appointment, { session });

        // 4. Store the idempotency record in the same transaction.
        try {
          await db.collection<IdempotencyRecord>("idempotencyKeys").insertOne(
            {
              _id: `${input.patientId.toHexString()}:${input.idempotencyKey}`,
              key: input.idempotencyKey,
              patientId: input.patientId,
              bodyHash: input.bodyHash,
              appointmentId,
              createdAt: input.now,
              // TODO: create a TTL index on expiresAt in the database setup.
              expiresAt: new Date(input.now.getTime() + 24 * 60 * 60 * 1000)
            },
            { session }
          );
        } catch (error) {
          if (isDuplicateKeyError(error)) {
            throw new IdempotencyTakenError();
          }
          throw error;
        }
      });

      const appointment = await (await appointmentsCollection(db)).findOne({ _id: appointmentId });
      if (appointment === null) {
        throw new Error("Appointment was created but could not be read back.");
      }

      return { status: "created", appointment };
    } catch (error) {
      if (error instanceof SlotTakenError) {
        return { status: "slot_taken" };
      }

      if (error instanceof IdempotencyTakenError) {
        const existing = await db
          .collection<IdempotencyRecord>("idempotencyKeys")
          .findOne({ _id: `${input.patientId.toHexString()}:${input.idempotencyKey}` });

        if (existing === null) {
          return { status: "idempotency_conflict" };
        }

        return existing.bodyHash === input.bodyHash
          ? { status: "idempotency_replay", appointmentId: existing.appointmentId }
          : { status: "idempotency_conflict" };
      }

      throw error;
    } finally {
      await session.endSession();
    }
  }
};
