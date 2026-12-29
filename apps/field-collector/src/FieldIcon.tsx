const paths = {
  mill: "M4 21V8l8-5 8 5v13M3 21h18M9 21v-5h6v5M8 10h1m6 0h1m-8 3h1m6 0h1",
  households: "M16 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2m19 0v-2a4 4 0 0 0-3-4m-3-12a4 4 0 0 1 0 8M13.5 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z",
  capture: "M9 5H5v4m10-4h4v4m0 6v4h-4m-6 0H5v-4m10-3a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z",
  sync: "M20 7v5h-5M4 17v-5h5m-5.2-1A8 8 0 0 1 17.5 6L20 9m.2 4A8 8 0 0 1 6.5 18L4 15",
  search: "m21 21-4.5-4.5M18 11a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z",
  plus: "M12 5v14M5 12h14",
  forward: "m9 6 6 6-6 6",
  back: "m15 18-6-6 6-6",
  check: "m5 12 4 4L19 6",
  document: "M14 3H6v18h12V7Zm0 0v4h4M9 12h6m-6 4h6",
  plot: "m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3V6Zm6-3v15m6-12v15",
  down: "m6 9 6 6 6-6",
  download: "M12 3v12m-4-4 4 4 4-4M4 16v4h16v-4",
  account: "M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2m11-14a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z",
} as const;

export default function FieldIcon({ name }: { name: keyof typeof paths }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75"
    strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]} /></svg>;
}
