import type { Collection, Document, ObjectId } from "mongodb";
import { getDb } from "../../database/mongo-client.ts";

export type Qualification = {
  degree: string;
  institution: string | null;
  year: number | null;
};

export type DoctorAddress = {
  line1: string;
  area: string;
  city: string;
  district: string;
  postalCode: string | null;
};

export type IndependentPractice = {
  name: string;
  address: DoctorAddress;
  contactPhone: string;
  active: boolean;
};

export type DoctorProfileDocument = {
  _id: ObjectId;
  displayName: string;
  bio: string | null;
  qualifications: Qualification[];
  independentPractice: IndependentPractice | null;
  defaultBookingMode: "instant" | "approval";
  verificationStatus: "not_submitted" | "pending" | "verified" | "rejected" | "revoked";
  profileImageKey: string | null;
  createdAt: Date;
  updatedAt: Date;
};

export type DoctorSpecialtyView = {
  specialtyId: ObjectId;
  name: string;
  isPrimary: boolean;
};

export type DoctorClinicView = {
  clinicId: ObjectId;
  name: string;
  slug: string;
  city: string;
};

export type DoctorPublicRepository = {
  findPublicById(doctorId: ObjectId): Promise<DoctorProfileDocument | null>;
  listSpecialties(doctorId: ObjectId): Promise<DoctorSpecialtyView[]>;
  listClinics(doctorId: ObjectId): Promise<DoctorClinicView[]>;
};

export type DoctorSearchParams = {
  q?: string;
  specialtyId?: ObjectId;
  clinicId?: ObjectId;
  sort: "displayName" | "-displayName";
  skip: number;
  limit: number;
};

export type DoctorSummaryRow = {
  _id: ObjectId;
  displayName: string;
  specialties: DoctorSpecialtyView[];
  clinics: DoctorClinicView[];
};

export type DoctorSearchRepository = {
  search(params: DoctorSearchParams): Promise<{ items: DoctorSummaryRow[]; total: number }>;
};

type SpecialtyJoinRow = {
  doctorId: ObjectId;
  specialtyId: ObjectId;
  isPrimary: boolean;
};

type ClinicJoinRow = {
  userId: ObjectId;
  clinicId: ObjectId;
};

async function doctorProfilesCollection(): Promise<Collection<DoctorProfileDocument>> {
  const db = await getDb();
  return db.collection<DoctorProfileDocument>("doctorProfiles");
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

async function fetchSpecialties(doctorIds: ObjectId[]): Promise<Map<string, DoctorSpecialtyView[]>> {
  const result = new Map<string, DoctorSpecialtyView[]>();
  if (doctorIds.length === 0) {
    return result;
  }

  const db = await getDb();
  const joins = await db
    .collection<SpecialtyJoinRow>("doctorSpecialties")
    .find(
      { doctorId: { $in: doctorIds } },
      { projection: { doctorId: 1, specialtyId: 1, isPrimary: 1 } }
    )
    .toArray();

  if (joins.length === 0) {
    return result;
  }

  const specialties = await db
    .collection("specialties")
    .find(
      { _id: { $in: joins.map((join) => join.specialtyId) }, active: true },
      { projection: { name: 1 } }
    )
    .toArray();

  const names = new Map(specialties.map((specialty) => [String(specialty._id), String(specialty.name)]));

  for (const join of joins) {
    const name = names.get(String(join.specialtyId));
    if (name === undefined) {
      continue;
    }

    const key = join.doctorId.toHexString();
    const list = result.get(key) ?? [];
    list.push({ specialtyId: join.specialtyId, name, isPrimary: join.isPrimary });
    result.set(key, list);
  }

  return result;
}

async function fetchClinics(doctorIds: ObjectId[]): Promise<Map<string, DoctorClinicView[]>> {
  const result = new Map<string, DoctorClinicView[]>();
  if (doctorIds.length === 0) {
    return result;
  }

  const db = await getDb();
  const memberships = await db
    .collection<ClinicJoinRow>("clinicMemberships")
    .find(
      { userId: { $in: doctorIds }, status: "active" },
      { projection: { userId: 1, clinicId: 1 } }
    )
    .toArray();

  if (memberships.length === 0) {
    return result;
  }

  const clinics = await db
    .collection("clinics")
    .find(
      { _id: { $in: memberships.map((membership) => membership.clinicId) }, status: "active" },
      { projection: { name: 1, slug: 1, "address.city": 1 } }
    )
    .toArray();

  const byId = new Map(
    clinics.map((clinic) => [
      String(clinic._id),
      {
        clinicId: clinic._id as ObjectId,
        name: String(clinic.name),
        slug: String(clinic.slug),
        city: String((clinic.address as { city?: unknown } | undefined)?.city ?? "")
      }
    ])
  );

  for (const membership of memberships) {
    const clinic = byId.get(String(membership.clinicId));
    if (clinic === undefined) {
      continue;
    }

    const key = membership.userId.toHexString();
    const list = result.get(key) ?? [];
    list.push(clinic);
    result.set(key, list);
  }

  return result;
}

export const doctorPublicRepository: DoctorPublicRepository = {
  async findPublicById(doctorId) {
    const db = await getDb();

    const account = await db
      .collection("user")
      .findOne(
        { _id: doctorId, role: "doctor", status: "active" },
        { projection: { _id: 1 } }
      );

    if (account === null) {
      return null;
    }

    const collection = await doctorProfilesCollection();
    return collection.findOne({ _id: doctorId, verificationStatus: "verified" });
  },

  async listSpecialties(doctorId) {
    return (await fetchSpecialties([doctorId])).get(doctorId.toHexString()) ?? [];
  },

  async listClinics(doctorId) {
    return (await fetchClinics([doctorId])).get(doctorId.toHexString()) ?? [];
  }
};

export const doctorSearchRepository: DoctorSearchRepository = {
  async search({ q, specialtyId, clinicId, sort, skip, limit }) {
    const db = await getDb();
    const match: Document = { verificationStatus: "verified" };

    if (q !== undefined) {
      match.displayName = { $regex: escapeRegex(q), $options: "i" };
    }

    const pipeline: Document[] = [
      { $match: match },
      { $lookup: { from: "user", localField: "_id", foreignField: "_id", as: "account" } },
      { $unwind: "$account" },
      { $match: { "account.status": "active" } }
    ];

    if (specialtyId !== undefined) {
      pipeline.push(
        {
          $lookup: {
            from: "doctorSpecialties",
            localField: "_id",
            foreignField: "doctorId",
            as: "specialtyJoins"
          }
        },
        { $match: { "specialtyJoins.specialtyId": specialtyId } }
      );
    }

    if (clinicId !== undefined) {
      pipeline.push(
        {
          $lookup: {
            from: "clinicMemberships",
            localField: "_id",
            foreignField: "userId",
            as: "memberships"
          }
        },
        { $match: { memberships: { $elemMatch: { clinicId, status: "active" } } } }
      );
    }

    pipeline.push(
      { $sort: sort === "-displayName" ? { displayName: -1, _id: 1 } : { displayName: 1, _id: 1 } },
      {
        $facet: {
          items: [
            { $skip: skip },
            { $limit: limit },
            { $project: { _id: 1, displayName: 1 } }
          ],
          total: [{ $count: "count" }]
        }
      }
    );

    const [facet] = await db.collection("doctorProfiles").aggregate<{
      items: Array<{ _id: ObjectId; displayName: string }>;
      total: Array<{ count: number }>;
    }>(pipeline).toArray();

    const rows = facet?.items ?? [];
    const total = facet?.total[0]?.count ?? 0;
    const ids = rows.map((row) => row._id);

    const [specialties, clinics] = await Promise.all([fetchSpecialties(ids), fetchClinics(ids)]);

    return {
      items: rows.map((row) => ({
        _id: row._id,
        displayName: row.displayName,
        specialties: specialties.get(row._id.toHexString()) ?? [],
        clinics: clinics.get(row._id.toHexString()) ?? []
      })),
      total
    };
  }
};
