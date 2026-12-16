declare module 'bun:test' {
  interface ExpectMatchers {
    toBe(expected: unknown): void;
    toEqual(expected: unknown): void;
    toHaveLength(length: number): void;
    toMatch(pattern: RegExp | string): void;
    toThrow(expected?: string | RegExp | Error): void;
    toBeCloseTo(expected: number, numDigits?: number): void;
    toContain(expected: unknown): void;
    toBeNull(): void;
    toBeUndefined(): void;
    toBeDefined(): void;
    toBeTruthy(): void;
    toBeFalsy(): void;
    toBeGreaterThan(expected: number): void;
    toBeLessThan(expected: number): void;
  }

  export function describe(name: string, fn: () => void): void;
  export function it(name: string, fn: () => void | Promise<void>): void;
  export function test(name: string, fn: () => void | Promise<void>): void;
  export function expect<T>(actual: T): ExpectMatchers & {
    not: ExpectMatchers;
  };
}
