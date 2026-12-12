import assert from "node:assert/strict";
import test from "node:test";
import { ObjectId } from "mongodb";
import { dhakaDateTimeToUtc } from "../src/lib/datetime.ts";
import type {
  AvailabilityRepository,
  DoctorProfileDocument,
  DoctorPublicRepository,
  DoctorSearchParams,
  DoctorSearchRepository,
  DoctorSummaryRow
} from "../src/modules/doctors/doctors.model.ts";
import {
  getDoctorAvailability,
  getPublicDoctor,
  searchDoctors
} from "../src/modules/doctors/doctors.service.ts";

const doctorId = new ObjectId();
const specialtyId = new ObjectId();
const clinicId = new ObjectId();

const profile: DoctorProfileDocument = {
  _id: doctorId,
  displayName: "Dr. Nusrat Rahman",
  bio: "Cardiology specialist",
  qualifications: [{ degree: "MBBS", institution: null, year: null }],
  independentPractice: null,
  defaultBookingMode: "approval",
  consultationFeeMinor: null,
  verificationStatus: "verified",
  verificationSubmittedAt: null,
  verifiedAt: null,
  verifiedBy: null,
  rejectionReason: null,
  verificationNotes: null,
  profileImageKey: null,
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
  updatedAt: new Date("2026-01-01T00:00:00.000Z"),
  revision: 1
};

const summaryRow: DoctorSummaryRow = {
  _id: doctorId,
  displayName: "Dr. Nusrat Rahman",
  specialties: [{ specialtyId, name: "Cardiology", isPrimary: true }],
  clinics: [{ clinicId, name: "Care Clinic", slug: "care-clinic", city: "Dhaka" }]
};

function createRepository(overrides: Partial<DoctorPublicRepository> = {}): DoctorPublicRepository {
  return {
    findPublicById: async (id) => (id.equals(doctorId) ? profile : null),
    listSpecialties: async () => [{ specialtyId, name: "Cardiology", isPrimary: true }],
    listClinics: async () => [{ clinicId, name: "Care Clinic", slug: "care-clinic", city: "Dhaka" }],
    ...overrides
  };
}

function createSearchRepository(
  overrides: Partial<DoctorSearchRepository> = {}
): DoctorSearchRepository {
  return {
    search: async () => ({ items: [summaryRow], total: 1 }),
    ...overrides
  };
}

function futureWeekday(weekday: number): string {
  const date = new Date();
  date.setUTCHours(0, 0, 0, 0);
  do {
    date.setUTCDate(date.getUTCDate() + 1);
  } while (date.getUTCDay() !== weekday);
  return date.toISOString().slice(0, 10);
}

const availabilityDate = futureWeekday(1);
const locationKey = `clinic:${clinicId.toHexString()}`;

function createAvailabilityRepository(
  overrides: Partial<AvailabilityRepository> = {}
): AvailabilityRepository {
  return {
    findAvailableDoctor: async () => ({
      _id: doctorId,
      defaultBookingMode: "approval",
      independentPractice: null
    }),
    listLocations: async () => [{ locationKey, name: "Care Clinic", clinicId }],
    listRules: async () => [
      {
        _id: new ObjectId(),
        doctorId,
        locationKey,
        weekday: 1,
        startTime: "09:00",
        endTime: "10:00",
        slotDurationMinutes: 20,
        bufferMinutes: 0,
        bookingMode: "inherit",
        active: true
      }
    ],
    listBlocks: async () => [],
    listReservedSlotKeys: async () => [],
    ...overrides
  };
}

test("maps a public doctor profile with specialties and clinics", async () => {
  const result = await getPublicDoctor(doctorId.toHexString(), createRepository());

  assert.equal(result.data.id, doctorId.toHexString());
  assert.equal(result.data.displayName, "Dr. Nusrat Rahman");
  assert.equal(result.data.specialties[0]?.name, "Cardiology");
  assert.equal(result.data.clinics[0]?.slug, "care-clinic");
  assert.equal(result.data.bookingMode, "approval");
});

test("rejects an invalid doctor id", async () => {
  await assert.rejects(
    () => getPublicDoctor("not-an-id", createRepository()),
    /doctorId must be/
  );
});

test("throws not found for an unknown doctor", async () => {
  await assert.rejects(
    () => getPublicDoctor(new ObjectId().toHexString(), createRepository()),
    /Doctor not found/
  );
});

test("searches doctors with pagination and mapped summaries", async () => {
  const result = await searchDoctors({}, createSearchRepository());

  assert.equal(result.data.length, 1);
  assert.equal(result.data[0]?.id, doctorId.toHexString());
  assert.equal(result.meta.total, 1);
  assert.equal(result.meta.page, 1);
});

test("passes parsed filters to the search repository", async () => {
  let received: DoctorSearchParams | undefined;
  const repository = createSearchRepository({
    search: async (params) => {
      received = params;
      return { items: [summaryRow], total: 1 };
    }
  });

  await searchDoctors(
    {
      q: "nusrat",
      specialtyId: specialtyId.toHexString(),
      sort: "-displayName",
      page: "2",
      pageSize: "5"
    },
    repository
  );

  assert.equal(received?.q, "nusrat");
  assert.equal(received?.sort, "-displayName");
  assert.equal(received?.skip, 5);
  assert.equal(received?.limit, 5);
  assert.ok(received?.specialtyId?.equals(specialtyId));
});

test("rejects a one-character search term", async () => {
  await assert.rejects(
    () => searchDoctors({ q: "a" }, createSearchRepository()),
    /q must be between 2 and 100/
  );
});

test("rejects an invalid sort field", async () => {
  await assert.rejects(
    () => searchDoctors({ sort: "createdAt" }, createSearchRepository()),
    /sort must be/
  );
});

test("rejects an invalid specialty id", async () => {
  await assert.rejects(
    () => searchDoctors({ specialtyId: "123" }, createSearchRepository()),
    /specialtyId must be/
  );
});

test("derives bookable slots from availability rules", async () => {
  const result = await getDoctorAvailability(
    doctorId.toHexString(),
    { from: availabilityDate, to: availabilityDate },
    createAvailabilityRepository()
  );

  assert.equal(result.data.length, 3);
  assert.equal(result.data[0]?.startAt, dhakaDateTimeToUtc(availabilityDate, "09:00").toISOString());
  assert.equal(result.data[0]?.clinicId, clinicId.toHexString());
  assert.equal(result.data[0]?.locationName, "Care Clinic");
  assert.equal(result.data[0]?.bookingMode, "approval");
});

test("excludes slots that are already reserved", async () => {
  const start = dhakaDateTimeToUtc(availabilityDate, "09:00");
  const end = new Date(start.getTime() + 20 * 60_000);
  const reservedKey = `${doctorId.toHexString()}:${start.toISOString()}/${end.toISOString()}`;

  const result = await getDoctorAvailability(
    doctorId.toHexString(),
    { from: availabilityDate, to: availabilityDate },
    createAvailabilityRepository({ listReservedSlotKeys: async () => [reservedKey] })
  );

  assert.equal(result.data.length, 2);
  assert.ok(!result.data.some((slot) => slot.startAt === start.toISOString()));
});

test("excludes slots overlapping a blocked period", async () => {
  const result = await getDoctorAvailability(
    doctorId.toHexString(),
    { from: availabilityDate, to: availabilityDate },
    createAvailabilityRepository({
      listBlocks: async () => [
        {
          _id: new ObjectId(),
          doctorId,
          startAt: dhakaDateTimeToUtc(availabilityDate, "09:10"),
          endAt: dhakaDateTimeToUtc(availabilityDate, "09:30")
        }
      ]
    })
  );

  assert.equal(result.data.length, 1);
  assert.equal(result.data[0]?.startAt, dhakaDateTimeToUtc(availabilityDate, "09:40").toISOString());
});

test("rejects an availability range longer than 31 days", async () => {
  await assert.rejects(
    () =>
      getDoctorAvailability(
        doctorId.toHexString(),
        { from: "2027-01-01", to: "2027-02-15" },
        createAvailabilityRepository()
      ),
    /at most 31 days/
  );
});

test("rejects an inverted date range", async () => {
  await assert.rejects(
    () =>
      getDoctorAvailability(
        doctorId.toHexString(),
        { from: "2027-01-10", to: "2027-01-01" },
        createAvailabilityRepository()
      ),
    /to must be on or after from/
  );
});

test("returns not found when the doctor is not available", async () => {
  await assert.rejects(
    () =>
      getDoctorAvailability(
        doctorId.toHexString(),
        { from: availabilityDate, to: availabilityDate },
        createAvailabilityRepository({ findAvailableDoctor: async () => null })
      ),
    /Doctor not found/
  );
});
