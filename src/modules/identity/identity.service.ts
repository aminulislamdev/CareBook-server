import { UnauthorizedError } from "../../lib/errors.ts";
import type { AuthenticatedUser } from "../../middleware/authenticate.ts";
import type { UserProfileDocument, UserRole } from "./identity.model.ts";

export type UserProfileDto = {
  id: string;
  role: UserRole;
  status: UserProfileDocument["status"];
  clinicId: string | null;
  verificationState: UserProfileDocument["verificationState"];
};

/**
 * Maps the authenticated principal to the /auth/me response.
 * Email is deliberately not part of this DTO (Path A identity decision).
 */
export function toUserProfileDto(user: AuthenticatedUser | undefined): UserProfileDto {
  if (user === undefined) {
    throw new UnauthorizedError();
  }

  return {
    id: user.id,
    role: user.role,
    status: user.status,
    clinicId: user.clinicId,
    verificationState: user.verificationState
  };
}
