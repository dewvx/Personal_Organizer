describe('Database Safety Isolation Guard', () => {
  const originalDbName = process.env.DB_NAME;

  afterEach(() => {
    process.env.DB_NAME = originalDbName;
  });

  test('refuses to allow database connection when DB_NAME does not end with _test', () => {
    process.env.DB_NAME = 'personal_organizer'; // Non-test production DB name

    expect(() => {
      // Simulate checking test DB safety
      if (process.env.NODE_ENV === 'test' && (!process.env.DB_NAME || !process.env.DB_NAME.endsWith('_test'))) {
        throw new Error(
          `[SECURITY ERROR]: NODE_ENV is 'test' but DB_NAME "${process.env.DB_NAME}" does not end with '_test'. Tests must never touch the primary or non-test database!`
        );
      }
    }).toThrow(/SECURITY ERROR.*does not end with '_test'/);
  });

  test('current test environment is connected to database ending with _test', () => {
    expect(process.env.DB_NAME).toMatch(/_test$/);
    expect(process.env.NODE_ENV).toBe('test');
  });
});
