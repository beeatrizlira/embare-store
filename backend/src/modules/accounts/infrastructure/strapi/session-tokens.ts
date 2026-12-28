import type { Core } from '@strapi/strapi';
import type { SessionTokens } from '../../application/ports';

export class StrapiSessionTokens implements SessionTokens {
  constructor(private readonly strapi: Core.Strapi) {}

  issue(userId: number): string {
    return this.strapi.plugin('users-permissions').service('jwt').issue({ id: userId });
  }
}
