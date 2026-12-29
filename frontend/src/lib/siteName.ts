/** Turn ALL-CAPS USGS site names into something readable. */
export function siteName(name: string): string {
  return name
    .toLowerCase()
    .replace(/(^|[\s(])([a-z])/g, (m) => m.toUpperCase())
    .replace(/ (At|Near|Above|Below|Of) /g, (m) => m.toLowerCase())
    .replace(/, [A-Z][a-z]\.?$/, (m) => m.toUpperCase())
}
