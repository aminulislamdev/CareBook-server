import { NotFoundError } from "../../lib/errors.ts";
import { pageMeta, parsePagination } from "../../lib/pagination.ts";
import { parseSlug } from "../../lib/validation.ts";
import {
  specialtyRepository,
  type SpecialtyDocument,
  type SpecialtyRepository
} from "./directory.model.ts";

export type SpecialtyDto = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
};

function toDto(document: SpecialtyDocument): SpecialtyDto {
  return {
    id: document._id.toHexString(),
    name: document.name,
    slug: document.slug,
    description: document.description
  };
}

export async function listSpecialties(
  query: Record<string, unknown>,
  repository: SpecialtyRepository = specialtyRepository
) {
  const pagination = parsePagination(query);
  const { items, total } = await repository.listActive(pagination.skip, pagination.pageSize);

  return {
    data: items.map(toDto),
    meta: pageMeta(pagination, total)
  };
}

export async function getSpecialtyBySlug(
  slug: unknown,
  repository: SpecialtyRepository = specialtyRepository
) {
  const document = await repository.findActiveBySlug(parseSlug(slug));

  if (document === null) {
    throw new NotFoundError("Specialty not found.");
  }

  return { data: toDto(document), meta: {} };
}
