import assert from "node:assert/strict";
import test from "node:test";
import { ObjectId } from "mongodb";
import type {
  SpecialtyDocument,
  SpecialtyRepository
} from "../src/modules/directory/directory.model.ts";
import {
  getSpecialtyBySlug,
  listSpecialties
} from "../src/modules/directory/directory.service.ts";

function createDocument(overrides: Partial<SpecialtyDocument> = {}): SpecialtyDocument {
  return {
    _id: new ObjectId(),
    name: "Cardiology",
    slug: "cardiology",
    description: "Heart care",
    active: true,
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-01T00:00:00.000Z"),
    ...overrides
  };
}

function createRepository(overrides: Partial<SpecialtyRepository> = {}): SpecialtyRepository {
  return {
    listActive: async () => ({ items: [createDocument()], total: 1 }),
    findActiveBySlug: async (slug) => (slug === "cardiology" ? createDocument() : null),
    ...overrides
  };
}

test("lists specialties with pagination metadata", async () => {
  const result = await listSpecialties({ page: "1", pageSize: "10" }, createRepository());

  assert.equal(result.data.length, 1);
  assert.equal(result.data[0]?.slug, "cardiology");
  assert.equal(result.meta.page, 1);
  assert.equal(result.meta.pageSize, 10);
  assert.equal(result.meta.total, 1);
  assert.equal(result.meta.totalPages, 1);
});

test("rejects an invalid page", async () => {
  await assert.rejects(
    () => listSpecialties({ page: "0" }, createRepository()),
    /page must be an integer/
  );
});

test("returns one specialty by slug", async () => {
  const result = await getSpecialtyBySlug("cardiology", createRepository());

  assert.equal(result.data.name, "Cardiology");
  assert.deepEqual(result.meta, {});
});

test("throws not found for an unknown slug", async () => {
  await assert.rejects(
    () => getSpecialtyBySlug("unknown", createRepository()),
    /Specialty not found/
  );
});

test("rejects an invalid slug", async () => {
  await assert.rejects(
    () => getSpecialtyBySlug("Not A Slug", createRepository()),
    /slug must be/
  );
});
