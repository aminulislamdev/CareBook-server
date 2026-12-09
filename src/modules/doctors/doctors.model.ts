import type { Collection, ObjectId } from "mongodb";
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

type SpecialtyJoinRow = {
  specialtyId: ObjectId;
  isPrimary: boolean;
};

type ClinicJoinRow = {
  clinicId: ObjectId;
};

async function doctorProfilesCollection(): Promise<Collection<DoctorProfileDocument>> {
  const db = await getDb();
  return db.collection<DoctorProfileDocument>("doctorProfiles");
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
    const db = await getDb();
    const joins = await db
      .collection<SpecialtyJoinRow>("doctorSpecialties")
      .find({ doctorId }, { projection: { specialtyId: 1, isPrimary: 1 } })
      .toArray();

    if (joins.length === 0) {
      return [];
    }

    const specialtyIds = joins.map((join) => join.specialtyId);
    const specialties = await db
      .collection("specialties")
      .find({ _id: { $in: specialtyIds }, active: true }, { projection: { name: 1 } })
      .toArray();

    const names = new Map(specialties.map((specialty) => [String(specialty._id), String(specialty.name)]));

    return joins.flatMap((join) => {
      const name = names.get(String(join.specialtyId));
      return name === undefined
        ? []
        : [{ specialtyId: join.specialtyId, name, isPrimary: join.isPrimary }];
    });
  },

  async listClinics(doctorId) {
    const db = await getDb();
    const memberships = await db
      .collection<ClinicJoinRow>("clinicMemberships")
      .find({ userId: doctorId, status: "active" }, { projection: { clinicId: 1 } })
      .toArray();

    if (memberships.length === 0) {
      return [];
    }

    const clinicIds = memberships.map((membership) => membership.clinicId);
    const clinics = await db
      .collection("clinics")
      .find(
        { _id: { $in: clinicIds }, status: "active" },
        { projection: { name: 1, slug: 1, "address.city": 1 } }
      )
      .toArray();

    return clinics.map((clinic) => ({
      clinicId: clinic._id as ObjectId,
      name: String(clinic.name),
      slug: String(clinic.slug),
      city: String((clinic.address as { city?: unknown } | undefined)?.city ?? "")
    }));
  }
};
