import { NotFoundError } from "../../lib/errors.ts";
import { parseObjectId } from "../../lib/validation.ts";
import {
  doctorPublicRepository,
  type DoctorClinicView,
  type DoctorProfileDocument,
  type DoctorPublicRepository,
  type DoctorSpecialtyView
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
