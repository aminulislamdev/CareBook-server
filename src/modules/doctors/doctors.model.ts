import { ObjectId, type Collection, type Document } from "mongodb";
import { connectDb, getDb } from "../../database/mongo-client.ts";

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
  consultationFeeMinor: number | null;
  verificationStatus: "not_submitted" | "pending" | "verified" | "rejected" | "revoked";
  verificationSubmittedAt: Date | null;
  verifiedAt: Date | null;
  verifiedBy: ObjectId | null;
  rejectionReason: string | null;
  verificationNotes: string | null;
  profileImageKey: string | null;
  createdAt: Date;
  updatedAt: Date;
  revision: number;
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

export type AvailabilityDoctor = {
  _id: ObjectId;
  defaultBookingMode: "instant" | "approval";
  independentPractice: IndependentPractice | null;
};

export type AvailabilityLocation = {
  locationKey: string;
  name: string;
  clinicId: ObjectId | null;
};

export type AvailabilityRuleDocument = {
  _id: ObjectId;
  doctorId: ObjectId;
  locationKey: string;
  weekday: number;
  startTime: string;
  endTime: string;
  slotDurationMinutes: number;
  bufferMinutes: number;
  bookingMode: "instant" | "approval" | "inherit";
  active: boolean;
};

export type BlockedDateDocument = {
  _id: ObjectId;
  doctorId: ObjectId;
  startAt: Date;
  endAt: Date;
};

type SlotKeyRow = { _id: string };

export type AvailabilityRepository = {
  findAvailableDoctor(doctorId: ObjectId): Promise<AvailabilityDoctor | null>;
  listLocations(doctorId: ObjectId, clinicId?: ObjectId): Promise<AvailabilityLocation[]>;
  listRules(doctorId: ObjectId, weekdays: number[]): Promise<AvailabilityRuleDocument[]>;
  listBlocks(doctorId: ObjectId, startAt: Date, endAt: Date): Promise<BlockedDateDocument[]>;
  listReservedSlotKeys(doctorId: ObjectId, startAt: Date, endAt: Date): Promise<string[]>;
};

export const availabilityRepository: AvailabilityRepository = {
  async findAvailableDoctor(doctorId) {
    const db = await getDb();
    const account = await db
      .collection("user")
      .findOne({ _id: doctorId, role: "doctor", status: "active" }, { projection: { _id: 1 } });

    if (account === null) {
      return null;
    }

    const profile = await db
      .collection<DoctorProfileDocument>("doctorProfiles")
      .findOne(
        { _id: doctorId, verificationStatus: "verified" },
        { projection: { defaultBookingMode: 1, independentPractice: 1 } }
      );

    if (profile === null) {
      return null;
    }

    return {
      _id: profile._id,
      defaultBookingMode: profile.defaultBookingMode,
      independentPractice: profile.independentPractice
    };
  },

  async listLocations(doctorId, clinicId) {
    const db = await getDb();
    const membershipFilter =
      clinicId === undefined
        ? { userId: doctorId, status: "active" as const }
        : { userId: doctorId, status: "active" as const, clinicId };

    const memberships = await db
      .collection<ClinicJoinRow>("clinicMemberships")
      .find(membershipFilter, { projection: { clinicId: 1 } })
      .toArray();

    const clinics =
      memberships.length === 0
        ? []
        : await db
            .collection("clinics")
            .find(
              { _id: { $in: memberships.map((membership) => membership.clinicId) }, status: "active" },
              { projection: { name: 1 } }
            )
            .toArray();

    const locations: AvailabilityLocation[] = clinics.map((clinic) => ({
      locationKey: `clinic:${String(clinic._id)}`,
      name: String(clinic.name),
      clinicId: clinic._id as ObjectId
    }));

    if (clinicId === undefined) {
      const profile = await db
        .collection<DoctorProfileDocument>("doctorProfiles")
        .findOne(
          { _id: doctorId, verificationStatus: "verified" },
          { projection: { independentPractice: 1 } }
        );

      if (profile?.independentPractice?.active === true) {
        locations.push({
          locationKey: `independent:${doctorId.toHexString()}`,
          name: profile.independentPractice.name,
          clinicId: null
        });
      }
    }

    return locations;
  },

  async listRules(doctorId, weekdays) {
    const db = await getDb();
    return db
      .collection<AvailabilityRuleDocument>("doctorAvailability")
      .find(
        { doctorId, active: true, weekday: { $in: weekdays } },
        {
          projection: {
            locationKey: 1,
            weekday: 1,
            startTime: 1,
            endTime: 1,
            slotDurationMinutes: 1,
            bufferMinutes: 1,
            bookingMode: 1,
            active: 1
          }
        }
      )
      .toArray();
  },

  async listBlocks(doctorId, startAt, endAt) {
    const db = await getDb();
    return db
      .collection<BlockedDateDocument>("blockedDates")
      .find(
        { doctorId, startAt: { $lt: endAt }, endAt: { $gt: startAt } },
        { projection: { startAt: 1, endAt: 1 } }
      )
      .toArray();
  },

  async listReservedSlotKeys(doctorId, startAt, endAt) {
    const db = await getDb();
    const rows = await db
      .collection<SlotKeyRow>("slotReservations")
      .find(
        { doctorId, startAt: { $lt: endAt }, endAt: { $gt: startAt } },
        { projection: { _id: 1 } }
      )
      .toArray();

    return rows.map((row) => row._id);
  }
};

export type DoctorProfileUpdate = {
  displayName?: string;
  bio?: string;
  qualifications?: Qualification[];
  independentPractice?: IndependentPractice | null;
  defaultBookingMode?: "instant" | "approval";
  consultationFeeMinor?: number;
};

export type DoctorUpdateResult =
  | { status: "updated"; profile: DoctorProfileDocument }
  | { status: "conflict" }
  | { status: "not_found" };

export type DoctorUpdateRepository = {
  updateProfile(
    doctorId: ObjectId,
    update: DoctorProfileUpdate,
    revision: number
  ): Promise<DoctorUpdateResult>;
};

export const doctorUpdateRepository: DoctorUpdateRepository = {
  async updateProfile(doctorId, update, revision) {
    const collection = await doctorProfilesCollection();

    const updated = await collection.findOneAndUpdate(
      { _id: doctorId, revision },
      { $set: { ...update, updatedAt: new Date() }, $inc: { revision: 1 } },
      { returnDocument: "after" }
    );

    if (updated !== null) {
      return { status: "updated", profile: updated };
    }

    const exists = await collection.findOne({ _id: doctorId }, { projection: { _id: 1 } });
    return exists === null ? { status: "not_found" } : { status: "conflict" };
  }
};

export type DoctorSelfRepository = {
  findById(doctorId: ObjectId): Promise<DoctorProfileDocument | null>;
};

export const doctorSelfRepository: DoctorSelfRepository = {
  async findById(doctorId) {
    const collection = await doctorProfilesCollection();
    return collection.findOne({ _id: doctorId });
  }
};

type DoctorSpecialtyJoinDocument = {
  _id: ObjectId;
  doctorId: ObjectId;
  specialtyId: ObjectId;
  isPrimary: boolean;
  createdAt: Date;
};

export type SpecialtyUpdateResult =
  | { status: "updated"; specialties: DoctorSpecialtyView[] }
  | { status: "unknown_specialty" };

export type DoctorSpecialtyUpdateRepository = {
  replaceSpecialties(
    doctorId: ObjectId,
    specialtyIds: ObjectId[]
  ): Promise<SpecialtyUpdateResult>;
};

/** Internal signal used to stop the transaction when a specialty is missing. */
class UnknownSpecialtyError extends Error {}

export const doctorSpecialtyUpdateRepository: DoctorSpecialtyUpdateRepository = {
  async replaceSpecialties(doctorId, specialtyIds) {
    const [db, client] = await Promise.all([getDb(), connectDb()]);
    const session = client.startSession();

    try {
      await session.withTransaction(async () => {
        // 1. Every requested specialty must exist and be active.
        const activeCount = await db.collection("specialties").countDocuments(
          { _id: { $in: specialtyIds }, active: true },
          { session }
        );

        if (activeCount !== specialtyIds.length) {
          throw new UnknownSpecialtyError();
        }

        const collection = db.collection<DoctorSpecialtyJoinDocument>("doctorSpecialties");
        const existing = await collection
          .find({ doctorId }, { session, projection: { specialtyId: 1 } })
          .toArray();

        const existingIds = new Set(existing.map((row) => row.specialtyId.toHexString()));
        const wantedIds = new Set(specialtyIds.map((id) => id.toHexString()));

        // 2. Remove only the specialties the doctor deselected.
        const removedIds = [...existingIds]
          .filter((id) => !wantedIds.has(id))
          .map((id) => new ObjectId(id));

        if (removedIds.length > 0) {
          await collection.deleteMany(
            { doctorId, specialtyId: { $in: removedIds } },
            { session }
          );
        }

        // 3. Insert only the new ones, keeping existing isPrimary flags intact.
        const addedIds = specialtyIds.filter((id) => !existingIds.has(id.toHexString()));

        if (addedIds.length > 0) {
          await collection.insertMany(
            addedIds.map((specialtyId) => ({
              _id: new ObjectId(),
              doctorId,
              specialtyId,
              isPrimary: false,
              createdAt: new Date()
            })),
            { session }
          );
        }
      });
    } catch (error) {
      if (error instanceof UnknownSpecialtyError) {
        return { status: "unknown_specialty" };
      }
      throw error;
    } finally {
      await session.endSession();
    }

    const specialtiesByDoctor = await fetchSpecialties([doctorId]);
    return {
      status: "updated",
      specialties: specialtiesByDoctor.get(doctorId.toHexString()) ?? []
    };
  }
};

export type VerificationDocumentRow = {
  _id: ObjectId;
  doctorId: ObjectId;
  fileName: string;
  status: string;
  createdAt: Date;
};

export type VerificationRepository = {
  listDocuments(doctorId: ObjectId): Promise<VerificationDocumentRow[]>;
};

export const verificationRepository: VerificationRepository = {
  async listDocuments(doctorId) {
    const db = await getDb();
    return db
      .collection<VerificationDocumentRow>("doctorVerificationDocuments")
      .find({ doctorId }, { projection: { fileName: 1, status: 1, createdAt: 1 } })
      .sort({ createdAt: 1 })
      .toArray();
  }
};

export type VerificationSubmissionResult =
  | { status: "submitted"; profile: DoctorProfileDocument }
  | { status: "not_found" }
  | { status: "conflict"; currentStatus: DoctorProfileDocument["verificationStatus"] }
  | { status: "invalid_documents" };

export type VerificationSubmissionRepository = {
  submit(
    doctorId: ObjectId,
    documentIds: ObjectId[],
    notes: string | null
  ): Promise<VerificationSubmissionResult>;
};

export const verificationSubmissionRepository: VerificationSubmissionRepository = {
  async submit(doctorId, documentIds, notes) {
    const collection = await doctorProfilesCollection();
    const profile = await collection.findOne({ _id: doctorId });

    // 1. The profile must exist.
    if (profile === null) {
      return { status: "not_found" };
    }

    // 2. A pending or verified submission cannot be submitted again.
    if (profile.verificationStatus === "pending" || profile.verificationStatus === "verified") {
      return { status: "conflict", currentStatus: profile.verificationStatus };
    }

    // 3. Every document must belong to this doctor and be clean.
    const db = await getDb();
    const cleanCount = await db
      .collection<VerificationDocumentRow>("doctorVerificationDocuments")
      .countDocuments({ _id: { $in: documentIds }, doctorId, status: "clean" });

    if (cleanCount !== documentIds.length) {
      return { status: "invalid_documents" };
    }

    // 4. Move the profile to pending. The filter prevents a double submit.
    const now = new Date();
    const updated = await collection.findOneAndUpdate(
      { _id: doctorId, verificationStatus: { $nin: ["pending", "verified"] } },
      {
        $set: {
          verificationStatus: "pending",
          verificationSubmittedAt: now,
          rejectionReason: null,
          verificationNotes: notes,
          updatedAt: now
        },
        $inc: { revision: 1 }
      },
      { returnDocument: "after" }
    );

    if (updated === null) {
      const current = await collection.findOne(
        { _id: doctorId },
        { projection: { verificationStatus: 1 } }
      );

      return current === null
        ? { status: "not_found" }
        : { status: "conflict", currentStatus: current.verificationStatus };
    }

    return { status: "submitted", profile: updated };
  }
};
