import { validateProfile, type CustomerProfile } from '../domain/profile';
import { ValidationFailedError } from './errors';
import type { CustomerProfiles } from './ports';

export interface AccountIdentity {
  userId: number;
  email: string;
}

export interface AccountProfile extends CustomerProfile {
  email: string;
}

export interface ProfileDeps {
  profiles: CustomerProfiles;
}

export class GetProfile {
  constructor(private readonly deps: ProfileDeps) {}

  async execute({ userId, email }: AccountIdentity): Promise<AccountProfile> {
    const profile = await this.deps.profiles.get(userId);
    return { email, ...profile };
  }
}

export interface UpdateProfileInput extends AccountIdentity {
  data: unknown;
}

export class UpdateProfile {
  constructor(private readonly deps: ProfileDeps) {}

  async execute({ userId, email, data }: UpdateProfileInput): Promise<AccountProfile> {
    const result = validateProfile(data);
    if (result.ok === false) throw new ValidationFailedError(result.errors);
    await this.deps.profiles.save(userId, result.profile);
    return { email, ...result.profile };
  }
}
