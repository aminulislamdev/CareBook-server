import type { Collection, ObjectId } from "mongodb";
import { getDb } from "../../database/mongo-client.ts";

export type ClinicAddress = {
  line1: string;
  area: string;
  city: string;
  district: string;
  postalCode: string | null;
};

export type ClinicContact = {
  phone: string;
  email: string | null;
};

export type ClinicDocument = {
  _id: ObjectId;
  name: string;
  slug: string;
  description: string | null;
  address: ClinicAddress;
  contact: ClinicContact;
  status: "pending" | "active" | "inactive" | "suspended";
  verificationStatus: "pending" | "verified" | "rejected";
  createdAt: Date;
  updatedAt: Date;
};

export type ClinicListResult = {
  items: ClinicDocument[];
  total: number;
};

export type ClinicRepository = {
  listPublic(skip: number, limit: number): Promise<ClinicListResult>;
  findPublicBySlug(slug: string): Promise<ClinicDocument | null>;
};

async function clinicsCollection(): Promise<Collection<ClinicDocument>> {
  const db = await getDb();
  return db.collection<ClinicDocument>("clinics");
}

export const clinicRepository: ClinicRepository = {
  async listPublic(skip, limit) {
    const collection = await clinicsCollection();
    const filter = { status: "active" as const, verificationStatus: "verified" as const };

    const [items, total] = await Promise.all([
      collection.find(filter).sort({ name: 1, _id: 1 }).skip(skip).limit(limit).toArray(),
      collection.countDocuments(filter)
    ]);

    return { items, total };
  },

  async findPublicBySlug(slug) {
    const collection = await clinicsCollection();
    return collection.findOne({ slug, status: "active", verificationStatus: "verified" });
  }
};
