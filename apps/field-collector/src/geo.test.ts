import { expect, it } from "vitest";
import { parsePolygon, polygonMetrics } from "./geo";

it("interprets polygon vertices as longitude then latitude and computes a positive hectare area", () => {
  const points = parsePolygon("116.400000, 5.330000\n116.401000, 5.330000\n116.401000, 5.331000\n116.400000, 5.331000");
  const result = polygonMetrics(points);
  expect(result.centroid_lat).toBe("5.330500");
  expect(result.centroid_lon).toBe("116.400500");
  expect(Number(result.area_ha)).toBeGreaterThan(1);
  expect(Number(result.area_ha)).toBeLessThan(2);
});

it("rejects incomplete or out-of-range boundaries", () => {
  expect(() => parsePolygon("116,5\n116.01,5")).toThrow("at least three");
  expect(() => parsePolygon("181,5\n116,5\n116,5.1")).toThrow("outside valid coordinates");
});
