import { ValidationError } from "./errors.ts";

export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;

export type Pagination = {
  page: number;
  pageSize: number;
  skip: number;
};

function readSingle(value: unknown): string | undefined {
  if (typeof value === "string") {
    return value;
  }

  if (Array.isArray(value) && value.length === 1 && typeof value[0] === "string") {
    return value[0];
  }

  return undefined;
}

function parsePositiveInteger(value: unknown, name: string, fallback: number, max?: number): number {
  const raw = readSingle(value);
  if (raw === undefined) {
    return fallback;
  }

  const upper = max ?? Number.MAX_SAFE_INTEGER;
  const parsed = Number(raw);

  if (!Number.isInteger(parsed) || parsed < 1 || parsed > upper) {
    throw new ValidationError(`${name} must be an integer between 1 and ${upper}.`);
  }

  return parsed;
}

export function parsePagination(query: Record<string, unknown>): Pagination {
  const page = parsePositiveInteger(query.page, "page", 1);
  const pageSize = parsePositiveInteger(query.pageSize, "pageSize", DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE);

  return { page, pageSize, skip: (page - 1) * pageSize };
}

export function pageMeta(pagination: Pagination, total: number): Record<string, number> {
  return {
    page: pagination.page,
    pageSize: pagination.pageSize,
    total,
    totalPages: Math.ceil(total / pagination.pageSize)
  };
}
