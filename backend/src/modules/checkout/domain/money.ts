const BASIS_POINTS = 10_000;

export class Money {
  private constructor(readonly cents: number) {}

  static fromCents(cents: number): Money {
    if (!Number.isInteger(cents) || cents < 0) {
      throw new RangeError(`Valor monetario invalido: ${cents} centavos.`);
    }
    return new Money(cents);
  }

  static fromReais(reais: number): Money {
    return Money.fromCents(Math.round(reais * 100));
  }

  static zero(): Money {
    return new Money(0);
  }

  plus(other: Money): Money {
    return new Money(this.cents + other.cents);
  }

  minus(other: Money): Money {
    return new Money(Math.max(this.cents - other.cents, 0));
  }

  percent(basisPoints: number): Money {
    return new Money(Math.floor((this.cents * basisPoints + BASIS_POINTS / 2) / BASIS_POINTS));
  }

  allocate(parts: Money[]): Money[] {
    const total = parts.reduce((sum, part) => sum + part.cents, 0);
    if (total === 0) {
      throw new RangeError('Nao e possivel ratear sobre partes que somam zero.');
    }

    const exact = parts.map((part) => (this.cents * part.cents) / total);
    const shares = exact.map(Math.floor);
    let remainder = this.cents - shares.reduce((sum, share) => sum + share, 0);

    const byLargestFraction = exact
      .map((value, index) => ({ index, fraction: value - Math.floor(value) }))
      .sort((a, b) => b.fraction - a.fraction || a.index - b.index);

    for (const { index } of byLargestFraction) {
      if (remainder === 0) break;
      shares[index] += 1;
      remainder -= 1;
    }

    return shares.map((share) => new Money(share));
  }

  isZero(): boolean {
    return this.cents === 0;
  }

  toReais(): number {
    return this.cents / 100;
  }
}
