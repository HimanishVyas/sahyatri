export const km = (m: number) => `${(m / 1000).toFixed(1)} km`;
export const mins = (s: number) => `${Math.round(s / 60)} min`;
export const time = (iso: string) => new Date(iso).toLocaleString('en-IN', { weekday: 'short', hour: '2-digit', minute: '2-digit' });
export const rating = (avg: number | null, n: number) => (avg === null ? 'New' : `★ ${avg.toFixed(1)} (${n})`);
