import type { Collection, ObjectId } from "mongodb";
import { getDb } from "../../database/mongo-client.ts";

export type SpecialtyDocument = {
  _id: ObjectId;
  name: string;
  slug: string;
  description: string | null;
  active: boolean;
  createdBy?: ObjectId;
  createdAt: Date;
  updatedAt: Date;
};

export type SpecialtyListResult = {
  items: SpecialtyDocument[];
  total: number;
};

export type SpecialtyRepository = {
  listActive(skip: number, limit: number): Promise<SpecialtyListResult>;
  findActiveBySlug(slug: string): Promise<SpecialtyDocument | null>;
};

async function specialtiesCollection(): Promise<Collection<SpecialtyDocument>> {
  const db = await getDb();
  return db.collection<SpecialtyDocument>("specialties");
}

export const specialtyRepository: SpecialtyRepository = {
  async listActive(skip, limit) {
    const collection = await specialtiesCollection();
    const filter = { active: true };

    const [items, total] = await Promise.all([
      collection.find(filter).sort({ name: 1, _id: 1 }).skip(skip).limit(limit).toArray(),
      collection.countDocuments(filter)
    ]);

    return { items, total };
  },

  async findActiveBySlug(slug) {
    const collection = await specialtiesCollection();
    return collection.findOne({ slug, active: true });
  }
};
