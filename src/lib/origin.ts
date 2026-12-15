/**
 * Where a coffee comes from, as far as it is known: region, then country. A coffee that goes by its
 * region's name ("Guji") does not say it twice.
 */
export function origin(c: { name: string; region: string; country: string }): string[] {
  const same = (a: string, b: string) => a.toLocaleLowerCase() === b.toLocaleLowerCase();
  return [c.region, c.country].filter((place) => place && !same(place, c.name));
}
