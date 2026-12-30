// State shared by the inquiry form and the "add to inquiry" buttons.
import { readParams, type Occasion } from "./params";

export const OCCASION_LABELS: Record<Occasion, string> = {
  wedding: "Wedding", debut: "Debut / birthday / christening", brand: "Brand / commercial / event", post: "Editing / post-production",
};
export const ADDONS: Record<Occasion, string[]> = {
  wedding: ["Same Day Edit reception screening", "Roving Photoman by Core Memories", "Out-of-town: Calabarzon, Baguio or elsewhere in Luzon"],
  debut: ["Pre-debut concept shoot", "Same Day Edit screening", "Roving Photoman by Core Memories", "Aerial drone shots", "Out-of-town coverage"],
  brand: ["Storyboarded promo film", "Product or property photography", "Aerial drone shots", "Event same day edit", "Out-of-town coverage"],
  post: ["Photo culling and retouching", "Narrative video edit", "Filmic colour grade", "Social reel cut"],
};

export interface Booking { occasion: Occasion; addons: string[] }

let state: Booking = { occasion: "wedding", addons: [] };
let initialised = false;
const listeners = new Set<(b: Booking) => void>();

export const getBooking = () => state;
export function setBooking(next: Partial<Booking>) {
  const occasion = next.occasion ?? state.occasion;
  const addons = (next.addons ?? (occasion === state.occasion ? state.addons : [])).filter((a) => ADDONS[occasion].includes(a));
  state = { occasion, addons };
  listeners.forEach((l) => l(state));
}
export function subscribe(listener: (b: Booking) => void) {
  if (!initialised) {
    initialised = true;
    const { occasion } = readParams(location.search);
    if (occasion) state = { occasion, addons: [] };
  }
  listeners.add(listener);
  listener(state);
  return () => void listeners.delete(listener);
}
export function toggleAddon(addon: string) {
  setBooking({ addons: state.addons.includes(addon) ? state.addons.filter((a) => a !== addon) : [...state.addons, addon] });
}
export function summary(b: Booking) {
  const base = b.occasion === "wedding" ? "Full Wedding Photo & Film package" : `${OCCASION_LABELS[b.occasion]} coverage`;
  return [base, ...b.addons.map((a) => `+ ${a}`)].join(", ");
}
