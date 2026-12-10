/**
 * Read every row of a query. Supabase returns at most 1,000 rows at a time, so this
 * asks for page after page until one comes back short. `build` must return a fresh
 * query each time, with a stable order.
 */
export async function fetchAll<T>(build: () => any): Promise<T[]> {
  const size = 1000;
  const out: T[] = [];
  for (let from = 0; ; from += size) {
    const { data, error } = await build().range(from, from + size - 1);
    if (error) throw error;
    out.push(...((data || []) as T[]));
    if (!data || data.length < size) return out;
  }
}
