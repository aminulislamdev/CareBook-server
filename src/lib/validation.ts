import { ObjectId } from "mongodb";
import { ValidationError } from "./errors.ts";

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const OBJECT_ID_PATTERN = /^[a-f0-9]{24}$/i;

export function parseSlug(value: unknown, field = "slug"): string {
  if (typeof value !== "string" || !SLUG_PATTERN.test(value)) {
    throw new ValidationError(`${field} must be a lowercase kebab-case value.`);
  }

  return value;
}

export function parseObjectId(value: unknown, field = "id"): ObjectId {
  if (typeof value !== "string" || !OBJECT_ID_PATTERN.test(value)) {
    throw new ValidationError(`${field} must be a valid 24-character identifier.`);
  }

  return new ObjectId(value);
}
