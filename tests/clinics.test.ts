import assert from "node:assert/strict";
import test from "node:test";
import { ObjectId } from "mongodb";
import type {
  ClinicDocument,
  ClinicRepository
} from "../src/modules/clinics/clinics.model.ts";
import { getClinicBySlug, listClinics } from "../src/modules/clinics/clinics.service.ts";

function createDocument(overrides: Partial<ClinicDocument> = {}): ClinicDocument {
  return {
    _id: new ObjectId(),
    name: "Care Clinic",
    slug: "care-clinic",
    description: "Outpatient care",
    address: {
      line1: "12 Example Road",
      area: "Dhanmondi",
      city: "Dhaka",
      district: "Dhaka",
      postalCode: null
    },
    contact: { phone: "+8801700000000", email: null },
    status: "active",
    verificationStatus: "verified",
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-01T00:00:00.000Z"),
    ...overrides
  };
}

function createRepository(overrides: Partial<ClinicRepository> = {}): ClinicRepository {
  return {
    listPublic: async () => ({ items: [createDocument()], total: 1 }),
    findPublicBySlug: async (slug) => (slug === "care-clinic" ? createDocument() : null),
    ...overrides
  };
}

test("lists public clinics with pagination metadata", async () => {
  const result = await listClinics({}, createRepository());

  assert.equal(result.data.length, 1);
  assert.equal(result.data[0]?.slug, "care-clinic");
  assert.equal(result.meta.total, 1);
});

test("rejects a page size above the maximum", async () => {
  await assert.rejects(
    () => listClinics({ pageSize: "101" }, createRepository()),
    /pageSize must be an integer/
  );
});

test("returns a clinic by slug", async () => {
  const result = await getClinicBySlug("care-clinic", createRepository());
  assert.equal(result.data.name, "Care Clinic");
});

test("throws not found for an unknown clinic", async () => {
  await assert.rejects(
    () => getClinicBySlug("missing", createRepository()),
    /Clinic not found/
  );
});
