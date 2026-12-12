import type { ObjectId } from "mongodb";
import {
  addDaysToDateKey,
  dhakaDateTimeToUtc,
  enumerateDateKeys,
  minutesToTime,
  parseDateKey,
  parseTimeOfDay,
  timeToMinutes,
  weekdayOfDateKey
} from "../../lib/datetime.ts";
import {
  AppError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
  ValidationError
} from "../../lib/errors.ts";
import { pageMeta, parsePagination } from "../../lib/pagination.ts";
import {
  parseObjectId,
  parseOptionalObjectId,
  parseOptionalString
} from "../../lib/validation.ts";
import type { AuthenticatedUser } from "../../middleware/authenticate.ts";
import {
  availabilityRepository,
  doctorPublicRepository,
  doctorSearchRepository,
  doctorSelfRepository,
  doctorSpecialtyUpdateRepository,
  doctorUpdateRepository,
  verificationRepository,
  verificationSubmissionRepository,
  type AvailabilityRepository,
  type DoctorClinicView,
  type DoctorProfileDocument,
  type DoctorProfileUpdate,
  type DoctorPublicRepository,
  type DoctorSearchRepository,
  type DoctorSpecialtyView,
  type DoctorSpecialtyUpdateRepository,
  type DoctorSummaryRow,
  type DoctorUpdateRepository,
  type IndependentPractice,
  type Qualification,
  type VerificationDocumentRow,
  type VerificationRepository,
  type VerificationSubmissionRepository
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

const MAX_AVAILABILITY_RANGE_DAYS = 31;
const MS_PER_MINUTE = 60_000;

export type AvailabilitySlotDto = {
  startAt: string;
  endAt: string;
  clinicId: string | null;
  locationName: string;
  bookingMode: "instant" | "approval";
};

function overlaps(startAt: Date, endAt: Date, range: { startAt: Date; endAt: Date }): boolean {
  return range.startAt < endAt && range.endAt > startAt;
}

/** Treats 00:00 as end-of-day when the rule starts later; otherwise returns the literal end. */
function ruleEndMinutes(startTime: string, endTime: string): number {
  const start = timeToMinutes(startTime);
  const end = timeToMinutes(endTime);

  if (end === 0 && start > 0) {
    return 24 * 60;
  }

  return end;
}

export async function getDoctorAvailability(
  doctorId: unknown,
  query: Record<string, unknown>,
  repository: AvailabilityRepository = availabilityRepository
) {
  const id = parseObjectId(doctorId, "doctorId");
  const from = parseDateKey(query.from, "from");
  const to = parseDateKey(query.to, "to");

  if (to < from) {
    throw new ValidationError("to must be on or after from.");
  }

  const dates = enumerateDateKeys(from, to);
  if (dates.length > MAX_AVAILABILITY_RANGE_DAYS) {
    throw new ValidationError(`from and to must span at most ${MAX_AVAILABILITY_RANGE_DAYS} days.`);
  }

  const clinicId = parseOptionalObjectId(query.clinicId, "clinicId");
  const doctor = await repository.findAvailableDoctor(id);

  if (doctor === null) {
    throw new NotFoundError("Doctor not found.");
  }

  const rangeStart = dhakaDateTimeToUtc(from, "00:00");
  const rangeEnd = dhakaDateTimeToUtc(addDaysToDateKey(to, 1), "00:00");
  const weekdays = [...new Set(dates.map((date) => weekdayOfDateKey(date)))];

  const [locations, rules, blocks, reservedKeys] = await Promise.all([
    repository.listLocations(id, clinicId),
    repository.listRules(id, weekdays),
    repository.listBlocks(id, rangeStart, rangeEnd),
    repository.listReservedSlotKeys(id, rangeStart, rangeEnd)
  ]);

  const locationByKey = new Map(locations.map((location) => [location.locationKey, location]));
  const reserved = new Set(reservedKeys);
  const now = new Date();
  const slots = new Map<string, AvailabilitySlotDto>();

  for (const date of dates) {
    const weekday = weekdayOfDateKey(date);

    for (const rule of rules) {
      if (rule.weekday !== weekday) {
        continue;
      }

      const location = locationByKey.get(rule.locationKey);
      if (location === undefined) {
        continue;
      }

      const startTime = parseTimeOfDay(rule.startTime);
      const endTime = parseTimeOfDay(rule.endTime);
      const startMinutes = timeToMinutes(startTime);
      const endMinutes = ruleEndMinutes(startTime, endTime);
      const duration = rule.slotDurationMinutes;

      if (duration <= 0 || endMinutes <= startMinutes) {
        continue;
      }

      const step = duration + Math.max(0, rule.bufferMinutes);

      for (let minutes = startMinutes; minutes + duration <= endMinutes; minutes += step) {
        const startAt = dhakaDateTimeToUtc(date, minutesToTime(minutes));
        const endAt = new Date(startAt.getTime() + duration * MS_PER_MINUTE);

        if (startAt <= now) {
          continue;
        }

        if (blocks.some((block) => overlaps(startAt, endAt, block))) {
          continue;
        }

        const slotKey = `${id.toHexString()}:${startAt.toISOString()}/${endAt.toISOString()}`;
        if (reserved.has(slotKey)) {
          continue;
        }

        const bookingMode = rule.bookingMode === "inherit" ? doctor.defaultBookingMode : rule.bookingMode;

        slots.set(`${slotKey}:${location.locationKey}`, {
          startAt: startAt.toISOString(),
          endAt: endAt.toISOString(),
          clinicId: location.clinicId === null ? null : location.clinicId.toHexString(),
          locationName: location.name,
          bookingMode
        });
      }
    }
  }

  const data = [...slots.values()].sort(
    (a, b) => a.startAt.localeCompare(b.startAt) || a.locationName.localeCompare(b.locationName)
  );

  return { data, meta: {} };
}

const UPDATE_FIELDS = new Set([
  "displayName",
  "bio",
  "qualifications",
  "independentPractice",
  "defaultBookingMode",
  "consultationFeeMinor",
  "revision"
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseRevision(value: unknown): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 1) {
    throw new ValidationError("revision must be an integer greater than or equal to 1.");
  }

  return value;
}

function requiredString(value: unknown, field: string, maxLength: number): string {
  const parsed = parseOptionalString(value, field, 1, maxLength);
  if (parsed === undefined) {
    throw new ValidationError(`${field} is required.`);
  }

  return parsed;
}

function parseNullableString(value: unknown, field: string, maxLength: number): string | null {
  if (value === undefined || value === null) {
    return null;
  }

  if (typeof value !== "string") {
    throw new ValidationError(`${field} must be a string or null.`);
  }

  const trimmed = value.trim();
  if (trimmed.length > maxLength) {
    throw new ValidationError(`${field} must be at most ${maxLength} characters.`);
  }

  return trimmed;
}

function parseQualifications(value: unknown): Qualification[] | undefined {
  if (value === undefined) {
    return undefined;
  }

  if (!Array.isArray(value)) {
    throw new ValidationError("qualifications must be an array.");
  }

  if (value.length > 20) {
    throw new ValidationError("qualifications must contain at most 20 items.");
  }

  return value.map((item, index) => {
    if (!isRecord(item)) {
      throw new ValidationError(`qualifications[${index}] must be an object.`);
    }

    const degree = parseOptionalString(item.degree, `qualifications[${index}].degree`, 1, 120);
    if (degree === undefined) {
      throw new ValidationError(`qualifications[${index}].degree is required.`);
    }

    const institution = parseNullableString(
      item.institution,
      `qualifications[${index}].institution`,
      160
    );

    let year: number | null = null;
    if (item.year !== undefined && item.year !== null) {
      if (
        typeof item.year !== "number" ||
        !Number.isInteger(item.year) ||
        item.year < 1950 ||
        item.year > 2100
      ) {
        throw new ValidationError(`qualifications[${index}].year is invalid.`);
      }
      year = item.year;
    }

    return { degree, institution, year };
  });
}

function parseIndependentPractice(value: unknown): IndependentPractice | null | undefined {
  if (value === undefined) {
    return undefined;
  }

  if (value === null) {
    return null;
  }

  if (!isRecord(value)) {
    throw new ValidationError("independentPractice must be an object or null.");
  }

  if (!isRecord(value.address)) {
    throw new ValidationError("independentPractice.address is required.");
  }

  const address = {
    line1: requiredString(value.address.line1, "independentPractice.address.line1", 160),
    area: requiredString(value.address.area, "independentPractice.address.area", 120),
    city: requiredString(value.address.city, "independentPractice.address.city", 120),
    district: requiredString(value.address.district, "independentPractice.address.district", 120),
    postalCode: parseNullableString(
      value.address.postalCode,
      "independentPractice.address.postalCode",
      20
    )
  };

  const active = value.active === undefined ? true : value.active;
  if (typeof active !== "boolean") {
    throw new ValidationError("independentPractice.active must be a boolean.");
  }

  return {
    name: requiredString(value.name, "independentPractice.name", 160),
    address,
    contactPhone: requiredString(value.contactPhone, "independentPractice.contactPhone", 30),
    active
  };
}

function parseDoctorUpdate(body: unknown): { revision: number; update: DoctorProfileUpdate } {
  if (!isRecord(body)) {
    throw new ValidationError("Request body must be a JSON object.");
  }

  for (const key of Object.keys(body)) {
    if (!UPDATE_FIELDS.has(key)) {
      throw new ValidationError(`Unknown field: ${key}.`);
    }
  }

  const revision = parseRevision(body.revision);
  const update: DoctorProfileUpdate = {};

  const displayName = parseOptionalString(body.displayName, "displayName", 2, 120);
  if (displayName !== undefined) {
    update.displayName = displayName;
  }

  const bio = parseOptionalString(body.bio, "bio", 0, 2000);
  if (bio !== undefined) {
    update.bio = bio;
  }

  const qualifications = parseQualifications(body.qualifications);
  if (qualifications !== undefined) {
    update.qualifications = qualifications;
  }

  const independentPractice = parseIndependentPractice(body.independentPractice);
  if (independentPractice !== undefined) {
    update.independentPractice = independentPractice;
  }

  if (body.defaultBookingMode !== undefined) {
    if (body.defaultBookingMode !== "instant" && body.defaultBookingMode !== "approval") {
      throw new ValidationError("defaultBookingMode must be instant or approval.");
    }
    update.defaultBookingMode = body.defaultBookingMode;
  }

  if (body.consultationFeeMinor !== undefined) {
    if (
      typeof body.consultationFeeMinor !== "number" ||
      !Number.isInteger(body.consultationFeeMinor) ||
      body.consultationFeeMinor < 0
    ) {
      throw new ValidationError("consultationFeeMinor must be a non-negative integer.");
    }
    update.consultationFeeMinor = body.consultationFeeMinor;
  }

  if (Object.keys(update).length === 0) {
    throw new ValidationError("Provide at least one field to update.");
  }

  return { revision, update };
}

function toProfileDto(profile: DoctorProfileDocument) {
  return {
    id: profile._id.toHexString(),
    displayName: profile.displayName,
    bio: profile.bio,
    qualifications: profile.qualifications,
    independentPractice: profile.independentPractice,
    defaultBookingMode: profile.defaultBookingMode,
    consultationFeeMinor: profile.consultationFeeMinor,
    verificationStatus: profile.verificationStatus,
    ...(profile.verificationStatus === "rejected"
      ? { rejectionReason: profile.rejectionReason }
      : {}),
    createdAt: profile.createdAt.toISOString(),
    updatedAt: profile.updatedAt.toISOString(),
    revision: profile.revision
  };
}

export async function updateMyDoctorProfile(
  user: AuthenticatedUser | undefined,
  body: unknown,
  repository: DoctorUpdateRepository = doctorUpdateRepository
) {
  if (user === undefined) {
    throw new UnauthorizedError();
  }

  if (user.role !== "doctor") {
    throw new ForbiddenError("Only doctors can update a doctor profile.");
  }

  const { revision, update } = parseDoctorUpdate(body);
  const doctorId = parseObjectId(user.id, "doctorId");
  const result = await repository.updateProfile(doctorId, update, revision);

  if (result.status === "not_found") {
    throw new NotFoundError("Doctor profile not found.");
  }

  if (result.status === "conflict") {
    throw new ConflictError(
      "REVISION_CONFLICT",
      "The profile changed since it was loaded. Refresh and try again.",
      "Revision conflict"
    );
  }

  return { data: toProfileDto(result.profile), meta: {} };
}

export type DoctorSelfDependencies = {
  findProfile?: (doctorId: ObjectId) => Promise<DoctorProfileDocument | null>;
  listSpecialties?: (doctorId: ObjectId) => Promise<DoctorSpecialtyView[]>;
};

export async function getMyDoctorProfile(
  user: AuthenticatedUser | undefined,
  dependencies: DoctorSelfDependencies = {}
) {
  if (user === undefined) {
    throw new UnauthorizedError();
  }

  if (user.role !== "doctor") {
    throw new ForbiddenError("Only doctors can access this profile.");
  }

  const doctorId = parseObjectId(user.id, "doctorId");
  const profile = await (dependencies.findProfile ?? doctorSelfRepository.findById)(doctorId);

  if (profile === null) {
    throw new NotFoundError("Doctor profile not found.");
  }

  const specialties = await (
    dependencies.listSpecialties ?? doctorPublicRepository.listSpecialties
  )(doctorId);

  return {
    data: {
      ...toProfileDto(profile),
      specialties: specialties.map(toSpecialtyDto)
    },
    meta: {}
  };
}

export type DoctorSpecialtiesDependencies = {
  listSpecialties?: (doctorId: ObjectId) => Promise<DoctorSpecialtyView[]>;
};

export async function getMySpecialties(
  user: AuthenticatedUser | undefined,
  dependencies: DoctorSpecialtiesDependencies = {}
) {
  if (user === undefined) {
    throw new UnauthorizedError();
  }

  if (user.role !== "doctor") {
    throw new ForbiddenError("Only doctors can access this resource.");
  }

  const doctorId = parseObjectId(user.id, "doctorId");
  const specialties = await (
    dependencies.listSpecialties ?? doctorPublicRepository.listSpecialties
  )(doctorId);

  return { data: specialties.map(toSpecialtyDto), meta: {} };
}

/**
 * Reads `specialtyIds` from the request body.
 * Every value must be a 24-character id and no id may appear twice.
 */
function parseSpecialtyIds(body: unknown): ObjectId[] {
  if (!isRecord(body)) {
    throw new ValidationError("Request body must be a JSON object.");
  }

  const value = body.specialtyIds;
  if (!Array.isArray(value) || value.length === 0) {
    throw new ValidationError("specialtyIds must be a non-empty array.");
  }

  const seen = new Set<string>();

  return value.map((item, index) => {
    const id = parseObjectId(item, `specialtyIds[${index}]`);
    const key = id.toHexString();

    if (seen.has(key)) {
      throw new ValidationError("specialtyIds must not contain duplicates.");
    }

    seen.add(key);
    return id;
  });
}

export async function replaceMySpecialties(
  user: AuthenticatedUser | undefined,
  body: unknown,
  repository: DoctorSpecialtyUpdateRepository = doctorSpecialtyUpdateRepository
) {
  if (user === undefined) {
    throw new UnauthorizedError();
  }

  if (user.role !== "doctor") {
    throw new ForbiddenError("Only doctors can update their specialties.");
  }

  const specialtyIds = parseSpecialtyIds(body);
  const doctorId = parseObjectId(user.id, "doctorId");
  const result = await repository.replaceSpecialties(doctorId, specialtyIds);

  if (result.status === "unknown_specialty") {
    throw new NotFoundError("One or more specialties were not found or are inactive.");
  }

  return { data: result.specialties.map(toSpecialtyDto), meta: {} };
}

export type DoctorVerificationDependencies = {
  findProfile?: (doctorId: ObjectId) => Promise<DoctorProfileDocument | null>;
  listDocuments?: (doctorId: ObjectId) => Promise<VerificationDocumentRow[]>;
};

export async function getMyVerification(
  user: AuthenticatedUser | undefined,
  dependencies: DoctorVerificationDependencies = {}
) {
  if (user === undefined) {
    throw new UnauthorizedError();
  }

  if (user.role !== "doctor") {
    throw new ForbiddenError("Only doctors can access this resource.");
  }

  const doctorId = parseObjectId(user.id, "doctorId");
  const profile = await (dependencies.findProfile ?? doctorSelfRepository.findById)(doctorId);

  if (profile === null) {
    throw new NotFoundError("Doctor profile not found.");
  }

  const documents = await (
    dependencies.listDocuments ?? verificationRepository.listDocuments
  )(doctorId);

  return { data: toVerificationDto(profile, documents), meta: {} };
}

function toVerificationDto(
  profile: DoctorProfileDocument,
  documents: VerificationDocumentRow[]
) {
  return {
    doctorId: profile._id.toHexString(),
    status: profile.verificationStatus,
    submittedAt: profile.verificationSubmittedAt,
    verifiedAt: profile.verifiedAt,
    rejectionReason: profile.rejectionReason,
    documents: documents.map((document) => ({
      id: document._id.toHexString(),
      fileName: document.fileName,
      status: document.status,
      createdAt: document.createdAt
    }))
  };
}

/** Reads and checks documentIds/notes from the request body. */
function parseVerificationSubmission(body: unknown): {
  documentIds: ObjectId[];
  notes: string | null;
} {
  if (!isRecord(body)) {
    throw new ValidationError("Request body must be a JSON object.");
  }

  const rawIds = body.documentIds;
  if (!Array.isArray(rawIds) || rawIds.length === 0) {
    throw new ValidationError("documentIds must be a non-empty array.");
  }

  const seen = new Set<string>();
  const documentIds = rawIds.map((item, index) => {
    const id = parseObjectId(item, `documentIds[${index}]`);
    const key = id.toHexString();

    if (seen.has(key)) {
      throw new ValidationError("documentIds must not contain duplicates.");
    }

    seen.add(key);
    return id;
  });

  let notes: string | null = null;
  if (body.notes !== undefined) {
    if (typeof body.notes !== "string" || body.notes.length > 1000) {
      throw new ValidationError("notes must be a string of at most 1000 characters.");
    }
    notes = body.notes.trim() === "" ? null : body.notes.trim();
  }

  return { documentIds, notes };
}

export async function submitMyVerification(
  user: AuthenticatedUser | undefined,
  body: unknown,
  repository: VerificationSubmissionRepository = verificationSubmissionRepository,
  listDocuments: (doctorId: ObjectId) => Promise<VerificationDocumentRow[]> = verificationRepository.listDocuments
) {
  if (user === undefined) {
    throw new UnauthorizedError();
  }

  if (user.role !== "doctor") {
    throw new ForbiddenError("Only doctors can submit verification.");
  }

  const { documentIds, notes } = parseVerificationSubmission(body);
  const doctorId = parseObjectId(user.id, "doctorId");
  const result = await repository.submit(doctorId, documentIds, notes);

  if (result.status === "not_found") {
    throw new NotFoundError("Doctor profile not found.");
  }

  if (result.status === "conflict") {
    throw new ConflictError(
      "VERIFICATION_ALREADY_IN_PROGRESS",
      `Verification is already ${result.currentStatus}.`,
      "Verification cannot be submitted"
    );
  }

  if (result.status === "invalid_documents") {
    throw new AppError(
      "VERIFICATION_DOCUMENTS_INVALID",
      "Every document must belong to you and be clean.",
      422,
      "Verification documents are invalid"
    );
  }

  const documents = await listDocuments(doctorId);

  return { data: toVerificationDto(result.profile, documents), meta: {} };
}
