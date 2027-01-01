/**
 * The joined campaign as it was before the sleeping powers: every realm in its capital.
 * For tests of systems that need a developed realm from the first day.
 */
export function capitalStarts<T>(raw: T): T {
  const { starts: _starts, powers: _powers, ...rest } = raw as T & { starts?: unknown; powers?: unknown };
  return rest as T;
}
