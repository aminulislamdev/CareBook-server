// Seed reference data for development only. Not part of the API contract.
export type SeedSpecialty = {
  name: string;
  slug: string;
  description: string;
};

export const seedSpecialties: SeedSpecialty[] = [
  { name: "Cardiology", slug: "cardiology", description: "Heart and circulation care" },
  { name: "Dermatology", slug: "dermatology", description: "Skin, hair, and nails" },
  { name: "Pediatrics", slug: "pediatrics", description: "Child health" },
  { name: "Orthopedics", slug: "orthopedics", description: "Bones, joints, and muscles" },
  { name: "Neurology", slug: "neurology", description: "Brain and nervous system" },
  { name: "General Medicine", slug: "general-medicine", description: "General internal medicine" },
  { name: "ENT", slug: "ent", description: "Ear, nose, and throat" },
  { name: "Gynecology", slug: "gynecology", description: "Women's health" }
];
