import assert from "node:assert/strict";
import test from "node:test";
import { ObjectId } from "mongodb";
import { closeDb, getDb } from "../src/database/mongo-client.ts";

// Live-DB test: runs only when a MongoDB connection is configured
// (e.g. `node --env-file=.env --test tests/booking-live-race.test.ts`).
const liveDatabase =
  process.env.MONGODB_URI !== undefined && process.env.MONGODB_DB_NAME !== undefined;

type ReservationRow = {
  _id: string;
  doctorId: ObjectId;
  locationKey: string;
  startAt: Date;
  endAt: Date;
  appointmentId: ObjectId;
  state: string;
  expiresAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

type AppointmentRow = {
  _id: ObjectId;
  slotKey: string;
  status: string;
  createdAt: Date;
};

test(
  "concurrent slot claims: exactly one reservation and one appointment",
  { skip: !liveDatabase },
  async () => {
    const db = await getDb();
    const reservations = db.collection<ReservationRow>("slotReservations");
    const appointments = db.collection<AppointmentRow>("appointments");

    const slotKey = `test-race:${new ObjectId().toHexString()}`;
    const doctorId = new ObjectId();
    const startAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const endAt = new Date(startAt.getTime() + 20 * 60 * 1000);

    async function attempt(appointmentId: ObjectId): Promise<"created" | "conflict"> {
      try {
        await reservations.insertOne({
          _id: slotKey,
          doctorId,
          locationKey: "test",
          startAt,
          endAt,
          appointmentId,
          state: "confirmed",
          expiresAt: null,
          createdAt: new Date(),
          updatedAt: new Date()
        });
      } catch (error) {
        const code =
          typeof error === "object" && error !== null && "code" in error
            ? (error as { code?: unknown }).code
            : undefined;

        if (code === 11000) {
          return "conflict";
        }

        throw error;
      }

      await appointments.insertOne({
        _id: appointmentId,
        slotKey,
        status: "confirmed",
        createdAt: new Date()
      });

      return "created";
    }

    try {
      const outcomes = await Promise.all([attempt(new ObjectId()), attempt(new ObjectId())]);
      assert.deepEqual(outcomes.sort(), ["conflict", "created"]);
      assert.equal(await reservations.countDocuments({ _id: slotKey }), 1);
      assert.equal(await appointments.countDocuments({ slotKey }), 1);
    } finally {
      await reservations.deleteMany({ _id: slotKey });
      await appointments.deleteMany({ slotKey });
      await closeDb();
    }
  }
);
