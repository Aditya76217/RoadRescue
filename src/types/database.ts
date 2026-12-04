export type UserRole = "driver" | "provider" | "admin";
export type VerificationStatus = "pending" | "verified" | "rejected" | "suspended";
export type AssignmentStatus = "offered" | "accepted" | "rejected" | "timed_out" | "cancelled";
export type PaymentMethod = "razorpay" | "cash";
export type PaymentStatus = "pending" | "paid" | "failed" | "refunded";
export type ComplaintStatus = "open" | "investigating" | "resolved" | "dismissed";

export type RequestStatus =
  | "created"
  | "searching"
  | "provider_assigned"
  | "provider_accepted"
  | "provider_on_the_way"
  | "provider_arrived"
  | "in_progress"
  | "completed"
  | "cancelled";

export interface Profile {
  id: string;
  email: string;
  full_name: string;
  phone: string | null;
  role: UserRole;
  avatar_url: string | null;
  city: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Vehicle {
  id: string;
  driver_id: string;
  registration_number: string;
  vehicle_type: string;
  brand: string;
  model: string;
  fuel_type: string;
  year: number | null;
  color: string | null;
  is_default: boolean;
  created_at: string;
  updated_at: string;
}

export interface ServiceCategory {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  base_price: number;
  per_km_rate: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface ServiceProvider {
  id: string;
  user_id: string;
  business_name: string;
  contact_phone: string;
  operating_area: string;
  service_radius_km: number;
  license_number: string | null;
  verification_status: VerificationStatus;
  verification_notes: string | null;
  verified_at: string | null;
  verified_by: string | null;
  is_available: boolean;
  rating_avg: number;
  total_reviews: number;
  completed_jobs: number;
  created_at: string;
  updated_at: string;
  profile?: Profile;
  services?: ProviderService[];
  location?: ProviderLocation | null;
}

export interface ProviderService {
  id: string;
  provider_id: string;
  category_slug: string;
  base_fee: number;
  is_active: boolean;
  created_at: string;
}

export interface ProviderLocation {
  provider_id: string;
  latitude: number;
  longitude: number;
  heading: number | null;
  speed_kmh: number | null;
  is_simulated: boolean;
  updated_at: string;
}

export interface ServiceRequest {
  id: string;
  driver_id: string;
  vehicle_id: string | null;
  assigned_provider_id: string | null;
  category_slug: string;
  problem_description: string;
  additional_instructions: string | null;
  image_urls: string[];
  breakdown_lat: number;
  breakdown_lng: number;
  breakdown_address: string | null;
  status: RequestStatus;
  straight_line_distance_km: number | null;
  road_distance_km: number | null;
  estimated_eta_minutes: number | null;
  estimated_cost: number | null;
  final_cost: number | null;
  cancellation_reason: string | null;
  matched_at: string | null;
  accepted_at: string | null;
  arrived_at: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
  driver?: Profile;
  vehicle?: Vehicle | null;
  provider?: ServiceProvider | null;
}

export interface RequestAssignment {
  id: string;
  request_id: string;
  provider_id: string;
  status: AssignmentStatus;
  haversine_distance_km: number;
  match_score: number;
  attempt_number: number;
  expires_at: string;
  responded_at: string | null;
  rejection_reason: string | null;
  created_at: string;
  updated_at: string;
  request?: ServiceRequest;
  provider?: ServiceProvider;
}

export interface TrustedContact {
  id: string;
  driver_id: string;
  name: string;
  phone: string;
  relationship: string | null;
  email: string | null;
  created_at: string;
  updated_at: string;
}

export interface EmergencyAlert {
  id: string;
  driver_id: string;
  request_id: string | null;
  latitude: number;
  longitude: number;
  address_hint: string | null;
  notes: string | null;
  notified_contact_ids: string[];
  status: "active" | "resolved";
  resolved_at: string | null;
  created_at: string;
  updated_at: string;
  driver?: Profile;
}

export interface Payment {
  id: string;
  request_id: string;
  driver_id: string;
  provider_id: string | null;
  amount: number;
  currency: string;
  method: PaymentMethod;
  status: PaymentStatus;
  razorpay_order_id: string | null;
  razorpay_payment_id: string | null;
  paid_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Review {
  id: string;
  request_id: string;
  driver_id: string;
  provider_id: string;
  rating: number;
  comment: string | null;
  created_at: string;
  updated_at: string;
  driver?: Profile;
}

export interface Notification {
  id: string;
  user_id: string;
  title: string;
  message: string;
  type: "info" | "success" | "warning" | "emergency";
  related_request_id: string | null;
  is_read: boolean;
  created_at: string;
}

export interface Complaint {
  id: string;
  request_id: string | null;
  reporter_id: string;
  against_provider_id: string | null;
  subject: string;
  description: string;
  status: ComplaintStatus;
  admin_notes: string | null;
  resolved_by: string | null;
  created_at: string;
  updated_at: string;
  reporter?: Profile;
}
