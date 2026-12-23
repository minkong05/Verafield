export function fixed(value: number, places: number): string {
  if (!Number.isFinite(value)) throw new Error("Enter a valid number.");
  return value.toFixed(places);
}

export function parsePolygon(text: string): [number, number][] {
  const points = text.trim().split(/\r?\n/).filter(Boolean).map((line) => {
    const parts = line.split(/[\s,]+/).map(Number);
    if (parts.length !== 2 || parts.some((value) => !Number.isFinite(value))) throw new Error("Each vertex needs longitude and latitude.");
    const [lon, lat] = parts;
    if (lon < -180 || lon > 180 || lat < -90 || lat > 90) throw new Error("A vertex is outside valid coordinates.");
    return [lon, lat] as [number, number];
  });
  if (points.length < 3) throw new Error("Add at least three polygon vertices.");
  return points;
}

export function polygonMetrics(points: [number, number][]) {
  const lat = points.reduce((sum, point) => sum + point[1], 0) / points.length;
  const lon = points.reduce((sum, point) => sum + point[0], 0) / points.length;
  const scaleX = 111320 * Math.cos(lat * Math.PI / 180);
  const scaleY = 110574;
  let twiceArea = 0;
  const [originLon, originLat] = points[0];
  for (let i = 0; i < points.length; i++) {
    const next = points[(i + 1) % points.length];
    twiceArea += ((points[i][0] - originLon) * scaleX) * ((next[1] - originLat) * scaleY)
      - ((next[0] - originLon) * scaleX) * ((points[i][1] - originLat) * scaleY);
  }
  const areaHa = Math.abs(twiceArea) / 2 / 10000;
  if (areaHa < 0.00005) throw new Error("Polygon area is too small or its vertices overlap.");
  return { centroid_lat: fixed(lat, 6), centroid_lon: fixed(lon, 6), area_ha: fixed(areaHa, 4) };
}

export function localDateTimeToIso(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) throw new Error("Enter a valid capture time.");
  return date.toISOString();
}
