import type { Collection } from "mongodb";
import { getDb } from "../../database/mongo-client.ts";

export type UserRole = "patient" | "doctor" | "clinic" | "admin";

export type UserProfileStatus = "pending" | "active" | "suspended" | "deactivated";

export type VerificationState =
  | "not_submitted"
  | "pending"
  | "verified"
  | "rejected"
  | "revoked"
  | "not_required";

/**
 * Linked profile keyed by the Better Auth user id (UD-03).
 * Stored in its own collection so Better Auth collections stay untouched.
 */
export type UserProfileDocument = {
  _id: string;
  role: UserRole;
  status: UserProfileStatus;
  clinicId?: string;
  verificationState: VerificationState;
  createdAt: Date;
  updatedAt: Date;
};

export type UserProfileRepository = {
  findById(userId: string): Promise<UserProfileDocument | null>;
};

async function userProfilesCollection(): Promise<Collection<UserProfileDocument>> {
  const db = await getDb();
  return db.collection<UserProfileDocument>("user_profiles");
}

export const userProfileRepository: UserProfileRepository = {
  async findById(userId) {
    const collection = await userProfilesCollection();
    return collection.findOne({ _id: userId });
  }
};
