import { NotFoundError } from "../../lib/errors.ts";
import { pageMeta, parsePagination } from "../../lib/pagination.ts";
import { parseSlug } from "../../lib/validation.ts";
import {
  clinicRepository,
  type ClinicAddress,
  type ClinicContact,
  type ClinicDocument,
  type ClinicRepository
} from "./clinics.model.ts";

export type ClinicPublicDto = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  address: ClinicAddress;
  contact: ClinicContact;
};

function toDto(document: ClinicDocument): ClinicPublicDto {
  return {
    id: document._id.toHexString(),
    name: document.name,
    slug: document.slug,
    description: document.description,
    address: document.address,
    contact: document.contact
  };
}

export async function listClinics(
  query: Record<string, unknown>,
  repository: ClinicRepository = clinicRepository
) {
  const pagination = parsePagination(query);
  const { items, total } = await repository.listPublic(pagination.skip, pagination.pageSize);

  return {
    data: items.map(toDto),
    meta: pageMeta(pagination, total)
  };
}

export async function getClinicBySlug(
  slug: unknown,
  repository: ClinicRepository = clinicRepository
) {
  const document = await repository.findPublicBySlug(parseSlug(slug));

  if (document === null) {
    throw new NotFoundError("Clinic not found.");
  }

  return { data: toDto(document), meta: {} };
}
