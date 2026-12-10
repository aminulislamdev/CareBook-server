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
import { NotFoundError, ValidationError } from "../../lib/errors.ts";
import { pageMeta, parsePagination } from "../../lib/pagination.ts";
import {
  parseObjectId,
  parseOptionalObjectId,
  parseOptionalString
} from "../../lib/validation.ts";
import {
  availabilityRepository,
  doctorPublicRepository,
  doctorSearchRepository,
  type AvailabilityRepository,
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
