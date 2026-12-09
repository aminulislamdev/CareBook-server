import assert from "node:assert/strict";
import test from "node:test";
import { ObjectId } from "mongodb";
import type {
  DoctorProfileDocument,
  DoctorPublicRepository,
  DoctorSearchParams,
  DoctorSearchRepository,
  DoctorSummaryRow
} from "../src/modules/doctors/doctors.model.ts";
import { getPublicDoctor, searchDoctors } from "../src/modules/doctors/doctors.service.ts";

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
  verificationStatus: "verified",
  profileImageKey: null,
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
  updatedAt: new Date("2026-01-01T00:00:00.000Z")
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
