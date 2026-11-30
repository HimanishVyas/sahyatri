export const km = (m: number) => (m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(1)} km`);
export const mins = (s: number) => {
  const m = Math.max(1, Math.round(s / 60));
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
};
export const clock = (iso: string) => new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
export const time = (iso: string) => {
  const d = new Date(iso);
  const today = new Date();
  const tomorrow = new Date(today.getTime() + 86_400_000);
  const day = d.toDateString() === today.toDateString() ? 'Today' : d.toDateString() === tomorrow.toDateString() ? 'Tomorrow' : d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
  return `${day}, ${clock(iso)}`;
};
/** "Leaves in 12 min" / "Leaving now" / "Left 3 min ago". */
export const leaves = (iso: string) => {
  const m = Math.round((new Date(iso).getTime() - Date.now()) / 60_000);
  if (Math.abs(m) <= 1) return 'Leaving now';
  if (m < 0) return `Left ${-m} min ago`;
  if (m < 60) return `Leaves in ${m} min`;
  return `Leaves ${time(iso)}`;
};
export const rating = (avg: number | null, n: number) => (avg === null ? 'New member' : `★ ${avg.toFixed(1)} · ${n} rides`);
export const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? name;
export const placeName = (p: { label?: string; lat: number; lng: number } | null | undefined) => p?.label || (p ? `${p.lat.toFixed(4)}, ${p.lng.toFixed(4)}` : '');
export const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};
/** Short departure for a list: "Now", "in 12 min", "6:30 pm". */
export const when = (iso: string) => {
  const m = Math.round((new Date(iso).getTime() - Date.now()) / 60_000);
  if (m <= 1) return 'Now';
  if (m < 60) return `in ${m} min`;
  return clock(iso);
};
/** Straight-line metres between two points. */
export const metres = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
  const r = (d: number) => (d * Math.PI) / 180;
  const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.sqrt(h));
};
/** Per-seat fuel share: "₹45", or "Free" when the owner waived it. */
export const rupees = (n: number) => (n > 0 ? `₹${n}` : 'Free');
