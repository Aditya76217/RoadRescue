export const SERVICE_CATEGORIES = [
  {
    slug: "mechanic",
    name: "Mechanic Assistance",
    shortName: "Mechanic",
    description: "Engine diagnostics, overheating, belt/starter faults, and roadside repairs.",
    basePrice: 499,
    perKmRate: 25,
    icon: "Wrench",
  },
  {
    slug: "towing",
    name: "Vehicle Towing",
    shortName: "Towing",
    description: "Flatbed or wheel-lift towing to nearest workshop or preferred garage.",
    basePrice: 1299,
    perKmRate: 45,
    icon: "Truck",
  },
  {
    slug: "tyre_repair",
    name: "Flat Tyre Repair",
    shortName: "Tyre Repair",
    description: "Puncture repair, spare wheel replacement, and tubeless valve service.",
    basePrice: 349,
    perKmRate: 20,
    icon: "CircleDot",
  },
  {
    slug: "battery",
    name: "Battery Jump-Start",
    shortName: "Battery",
    description: "12V jump-start, terminal cleaning, and alternator check.",
    basePrice: 399,
    perKmRate: 20,
    icon: "BatteryCharging",
  },
  {
    slug: "fuel_delivery",
    name: "Emergency Fuel Delivery",
    shortName: "Fuel Delivery",
    description: "Emergency petrol/diesel delivery (fuel cost billed at actuals + delivery).",
    basePrice: 299,
    perKmRate: 22,
    icon: "Fuel",
  },
  {
    slug: "minor_repair",
    name: "Minor Roadside Repair",
    shortName: "Minor Repair",
    description: "Key lockout assistance, fuse replacement, wiper/headlight quick fix.",
    basePrice: 399,
    perKmRate: 20,
    icon: "Settings2",
  },
] as const;

export type ServiceCategorySlug = (typeof SERVICE_CATEGORIES)[number]["slug"];

export const REQUEST_STATUS_STEPS = [
  { key: "created", label: "Request Created", description: "Breakdown request logged" },
  { key: "searching", label: "Searching Provider", description: "Evaluating nearby verified providers" },
  { key: "provider_assigned", label: "Provider Assigned", description: "Offer sent to best matched provider" },
  { key: "provider_accepted", label: "Provider Accepted", description: "Provider confirmed the dispatch" },
  { key: "provider_on_the_way", label: "On the Way", description: "Provider en route with live tracking" },
  { key: "provider_arrived", label: "Arrived", description: "Provider reached breakdown site" },
  { key: "in_progress", label: "Service in Progress", description: "Roadside repair or towing underway" },
  { key: "completed", label: "Completed", description: "Service finished and ready for rating/payment" },
] as const;

export type RequestStatusKey =
  | (typeof REQUEST_STATUS_STEPS)[number]["key"]
  | "cancelled";

export const ACTIVE_REQUEST_STATUSES: RequestStatusKey[] = [
  "created",
  "searching",
  "provider_assigned",
  "provider_accepted",
  "provider_on_the_way",
  "provider_arrived",
  "in_progress",
];

export const LOCATION_SHARING_STATUSES: RequestStatusKey[] = [
  "provider_accepted",
  "provider_on_the_way",
  "provider_arrived",
  "in_progress",
];

export const INDIA_HELPLINES = {
  emergency: {
    number: "112",
    label: "India Emergency (112)",
    description: "Police, Ambulance & Fire unified emergency response",
  },
  nhai: {
    number: "1033",
    label: "NHAI Highway Helpline (1033)",
    description: "24x7 National Highway patrol & accident assistance",
  },
} as const;

export const ROADSIDE_SAFETY_INSTRUCTIONS = [
  "Turn on your hazard warning lights immediately and steer safely to the left shoulder if possible.",
  "Place a reflective warning triangle 30–50 meters behind your vehicle on highways.",
  "Exit from the side away from moving traffic and wait behind a crash barrier if available.",
  "Keep your phone battery conserved and share your exact coordinates only with verified responders or trusted contacts.",
  "Never stand directly behind or in front of a disabled vehicle in active traffic lanes.",
];

export const VEHICLE_TYPES = ["Car", "SUV", "Two-Wheeler", "LCV / Van", "Truck"] as const;
export const FUEL_TYPES = ["Petrol", "Diesel", "CNG", "Electric", "Hybrid"] as const;
