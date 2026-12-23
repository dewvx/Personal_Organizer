declare module 'bun:test' {
  interface ExpectMatchers {
    toBe(expected: unknown): void;
    toEqual(expected: unknown): void;
    toHaveLength(length: number): void;
    toMatch(pattern: RegExp | string): void;
    toThrow(
      expected?:
        | string
        | RegExp
        | Error
        | (new (...args: never[]) => Error)
        | Function
    ): void;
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

  interface MockFunction<T extends (...args: never[]) => unknown = (...args: never[]) => unknown> {
    (...args: Parameters<T>): ReturnType<T>;
    mock: {
      calls: Array<Parameters<T>>;
    };
    mockClear(): void;
    mockReset(): void;
    mockRestore(): void;
    mockImplementation(fn: T): this;
    mockReturnValue(value: ReturnType<T>): this;
    mockResolvedValue(value: Awaited<ReturnType<T>>): this;
  }

  export namespace mock {
    function module(moduleName: string, factory: () => Record<string, unknown>): void;
    function restore(): void;
  }

  export function mock<T extends (...args: never[]) => unknown = (...args: never[]) => unknown>(
    fn?: T
  ): MockFunction<T>;
  export function beforeEach(fn: () => void | Promise<void>): void;
  export function describe(name: string, fn: () => void): void;
  export function it(name: string, fn: () => void | Promise<void>): void;
  export function test(name: string, fn: () => void | Promise<void>): void;
  export function expect<T>(actual: T): ExpectMatchers & {
    not: ExpectMatchers;
  };
}
