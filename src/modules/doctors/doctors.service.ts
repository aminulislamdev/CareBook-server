import { NotFoundError, ValidationError } from "../../lib/errors.ts";
import { pageMeta, parsePagination } from "../../lib/pagination.ts";
import {
  parseObjectId,
  parseOptionalObjectId,
  parseOptionalString
} from "../../lib/validation.ts";
import {
  doctorPublicRepository,
  doctorSearchRepository,
  type DoctorClinicView,
  type DoctorProfileDocument,
  type DoctorPublicRepository,
  type DoctorSearchRepository,
  type DoctorSpecialtyView,
  type DoctorSummaryRow
} from "./doctors.model.ts";

export type DoctorPublicDto = {
  id: string;
  displayName: string;
  bio: string | null;
  qualifications: DoctorProfileDocument["qualifications"];
  independentPractice: DoctorProfileDocument["independentPractice"];
  bookingMode: DoctorProfileDocument["defaultBookingMode"];
  specialties: Array<{ specialtyId: string; name: string; isPrimary: boolean }>;
  clinics: Array<{ id: string; name: string; slug: string; city: string }>;
};

export type DoctorSummaryDto = {
  id: string;
  displayName: string;
  specialties: Array<{ specialtyId: string; name: string; isPrimary: boolean }>;
  clinics: Array<{ id: string; name: string; slug: string; city: string }>;
};

function toSpecialtyDto(specialty: DoctorSpecialtyView) {
  return {
    specialtyId: specialty.specialtyId.toHexString(),
    name: specialty.name,
    isPrimary: specialty.isPrimary
  };
}

function toClinicDto(clinic: DoctorClinicView) {
  return {
    id: clinic.clinicId.toHexString(),
    name: clinic.name,
    slug: clinic.slug,
    city: clinic.city
  };
}

function toSummaryDto(row: DoctorSummaryRow): DoctorSummaryDto {
  return {
    id: row._id.toHexString(),
    displayName: row.displayName,
    specialties: row.specialties.map(toSpecialtyDto),
    clinics: row.clinics.map(toClinicDto)
  };
}

function parseDoctorSort(value: unknown): "displayName" | "-displayName" {
  if (value === undefined) {
    return "displayName";
  }

  if (value === "displayName" || value === "-displayName") {
    return value;
  }

  throw new ValidationError("sort must be displayName or -displayName.");
}

export async function searchDoctors(
  query: Record<string, unknown>,
  repository: DoctorSearchRepository = doctorSearchRepository
) {
  const pagination = parsePagination(query);
  const q = parseOptionalString(query.q, "q", 2, 100);
  const specialtyId = parseOptionalObjectId(query.specialtyId, "specialtyId");
  const clinicId = parseOptionalObjectId(query.clinicId, "clinicId");
  const sort = parseDoctorSort(query.sort);

  const { items, total } = await repository.search({
    q,
    specialtyId,
    clinicId,
    sort,
    skip: pagination.skip,
    limit: pagination.pageSize
  });

  return {
    data: items.map(toSummaryDto),
    meta: pageMeta(pagination, total)
  };
}

export async function getPublicDoctor(
  doctorId: unknown,
  repository: DoctorPublicRepository = doctorPublicRepository
) {
  const id = parseObjectId(doctorId, "doctorId");
  const profile = await repository.findPublicById(id);

  if (profile === null) {
    throw new NotFoundError("Doctor not found.");
  }

  const [specialties, clinics] = await Promise.all([
    repository.listSpecialties(id),
    repository.listClinics(id)
  ]);

  const data: DoctorPublicDto = {
    id: profile._id.toHexString(),
    displayName: profile.displayName,
    bio: profile.bio,
    qualifications: profile.qualifications,
    independentPractice: profile.independentPractice,
    bookingMode: profile.defaultBookingMode,
    specialties: specialties.map(toSpecialtyDto),
    clinics: clinics.map(toClinicDto)
  };

  return { data, meta: {} };
}
