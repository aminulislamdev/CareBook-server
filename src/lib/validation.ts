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

export function parseOptionalObjectId(value: unknown, field = "id"): ObjectId | undefined {
  if (value === undefined) {
    return undefined;
  }

  return parseObjectId(value, field);
}

export function parseOptionalString(
  value: unknown,
  field: string,
  minLength = 1,
  maxLength = 200
): string | undefined {
  if (value === undefined) {
    return undefined;
  }

  if (typeof value !== "string") {
    throw new ValidationError(`${field} must be a string.`);
  }

  const trimmed = value.trim();
  if (trimmed.length < minLength || trimmed.length > maxLength) {
    throw new ValidationError(`${field} must be between ${minLength} and ${maxLength} characters.`);
  }

  return trimmed;
}
