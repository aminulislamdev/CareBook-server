import assert from "node:assert/strict";
import test from "node:test";
import { ObjectId } from "mongodb";
import type {
  DoctorProfileDocument,
  DoctorPublicRepository
} from "../src/modules/doctors/doctors.model.ts";
import { getPublicDoctor } from "../src/modules/doctors/doctors.service.ts";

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

function createRepository(overrides: Partial<DoctorPublicRepository> = {}): DoctorPublicRepository {
  return {
    findPublicById: async (id) => (id.equals(doctorId) ? profile : null),
    listSpecialties: async () => [{ specialtyId, name: "Cardiology", isPrimary: true }],
    listClinics: async () => [{ clinicId, name: "Care Clinic", slug: "care-clinic", city: "Dhaka" }],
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
