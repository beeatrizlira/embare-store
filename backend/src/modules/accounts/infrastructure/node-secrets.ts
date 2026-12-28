import { createHash, randomBytes } from 'node:crypto';
import type { Secrets } from '../application/ports';

export class NodeSecrets implements Secrets {
  randomHex(bytes: number): string {
    return randomBytes(bytes).toString('hex');
  }

  sha256(text: string): string {
    return createHash('sha256').update(text).digest('hex');
  }
}
