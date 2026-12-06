// Core data model for NURA City Intelligence.
// Every record uses a stable ID so pages can link to each other (vehicle ↔ driver ↔ trip ↔ battery ↔ maintenance).

export type ZoneId = string;
export type VehicleId = string; // e.g. NA-042
export type DriverId = string; // e.g. DRV-1042
export type BookingId = string; // e.g. BK-261206-0421

export interface Zone {
  id: ZoneId; // e.g. adyar
  name: string;
  lat: number;
  lng: number;
  radiusKm: number;
  /** Relative demand weight (illustrative). */
  demand: number;
}

export type VehicleStatus = 'available' | 'on_trip' | 'idle' | 'charging' | 'maintenance' | 'offline';

export interface VehicleModel {
  name: string;
  batteryKwh: number;
  ratedRangeKm: number;
  motorKw: number;
  seats: number;
  topSpeed: number;
}

export interface Vehicle {
  id: VehicleId;
  registration: string;
  model: VehicleModel;
  zoneId: ZoneId;
  driverId: DriverId | null;
  commissionedAt: number;
  /** Odometer at the start of the demo history window. */
  baseOdometerKm: number;
  baseLifetimeTrips: number;
  /** Battery state of health (capacity remaining vs new), 0–100. */
  soh: number;
  color: string;
  /** Hidden quality factor that drives demo utilisation. */
  q: number;
}

export type EmploymentStatus = 'Active' | 'Probation' | 'On leave';

export interface Driver {
  id: DriverId;
  name: string;
  phone: string; // +91 format, masked in UI by default
  zoneId: ZoneId;
  vehicleId: VehicleId | null;
  previousVehicleIds: VehicleId[];
  joinedAt: number;
  employment: EmploymentStatus;
  languages: string[];
  documents: { name: string; status: 'Verified' | 'Pending' | 'Expiring soon'; validTill?: number }[];
  /** Typical shift start hour (IST). */
  shiftStart: number;
  shiftHours: number;
  q: number;
}

export interface Customer {
  id: string; // CUS-10234
  firstTripAt: number;
}

export type BookingStatus = 'requested' | 'assigned' | 'arriving' | 'in_progress' | 'completed' | 'cancelled' | 'failed';
export type PaymentMethod = 'UPI' | 'Cash' | 'Wallet';
export type PaymentStatus = 'Paid' | 'Pending' | 'Refunded' | 'Not charged';

export type CancelReason =
  | 'Customer changed plans'
  | 'Long pickup ETA'
  | 'Driver asked extra fare'
  | 'Driver refused destination'
  | 'Wrong pickup location'
  | 'Customer not reachable'
  | 'Vehicle issue'
  | 'Road blocked'
  | 'Booked by mistake';

export type Party = 'customer' | 'driver' | 'system' | 'neither';

export interface Trip {
  /** Booking ID. The trip ID is the same number with a TR- prefix. */
  id: BookingId;
  tripId: string;
  customerId: string;
  vehicleId: VehicleId | null;
  driverId: DriverId | null;
  requestedAt: number;
  assignedAt: number | null;
  arrivedAt: number | null;
  startedAt: number | null;
  endedAt: number | null;
  pickupZone: ZoneId;
  dropZone: ZoneId;
  pickup: { lat: number; lng: number; label: string };
  drop: { lat: number; lng: number; label: string };
  distanceKm: number;
  durationMin: number;
  pickupWaitMin: number;
  estimatedFare: number;
  finalFare: number; // 0 unless completed
  fare: { base: number; distance: number; waiting: number; discount: number };
  status: BookingStatus;
  cancelReason?: CancelReason;
  cancelledBy?: Party;
  payment: { method: PaymentMethod; status: PaymentStatus; refund: number };
  rating?: number;
  feedback?: string;
}

export interface ChargingSession {
  id: string;
  vehicleId: VehicleId;
  location: string;
  startAt: number;
  endAt: number | null; // null = still charging
  startSoc: number;
  endSoc: number;
  energyKwh: number;
  cost: number;
}

export type TicketStatus = 'Open' | 'In progress' | 'Awaiting parts' | 'Completed';
export type Priority = 'Low' | 'Medium' | 'High' | 'Critical';

export interface MaintenanceTicket {
  id: string; // MT-2401
  vehicleId: VehicleId;
  category: string;
  description: string;
  reportedAt: number;
  priority: Priority;
  serviceCentre: string;
  status: TicketStatus;
  estimatedCompletion: number;
  completedAt: number | null;
  partsReplaced: string[];
  cost: number;
  downtimeHours: number;
  notes: string[];
  periodic: boolean;
  /** Booked for a future date from the dashboard. */
  scheduled?: boolean;
}

export type ComplaintCategory =
  | 'Fare dispute'
  | 'Long wait time'
  | 'Rude behaviour'
  | 'Vehicle condition'
  | 'Route deviation'
  | 'Driver no-show'
  | 'Payment issue'
  | 'Customer no-show'
  | 'Safety concern';

export interface Complaint {
  id: string;
  bookingId: BookingId;
  vehicleId: VehicleId | null;
  driverId: DriverId | null;
  customerId: string;
  raisedAt: number;
  category: ComplaintCategory;
  against: 'driver' | 'customer' | 'service';
  status: 'Open' | 'Resolved';
  refundRequested: boolean;
}

export type ReviewStatus = 'Pending review' | 'Confirmed' | 'Overridden';

export interface CallAnalysis {
  id: string; // CA-1001
  bookingId: BookingId | null;
  recordingRef: string;
  durationSec: number;
  analysedAt: number;
  transcript: { t: string; speaker: 'Driver' | 'Customer'; text: string }[];
  speakerConfidence: number;
  rootCause: string;
  suggestedBy: Party | 'unknown';
  cancelledBy: Party | 'unknown';
  causedBy: Party | 'unknown';
  evidence: { t: string; quote: string; why: string }[];
  confidence: number;
  penaltyEligible: 'Eligible' | 'Pending verification' | 'Not applicable';
  review: { status: ReviewStatus; reviewer?: string; at?: number; finalCause?: Party | 'unknown'; note?: string };
}

export type Role =
  | 'Founder / Super Admin'
  | 'Operations Manager'
  | 'Fleet Manager'
  | 'Finance Manager'
  | 'Maintenance Manager'
  | 'Customer Support'
  | 'Read-only Analyst';

export interface AdminUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  lastActiveAt: number;
  active: boolean;
}

export interface AuditLog {
  id: string;
  at: number;
  actor: string;
  action: string;
  target: string;
}

export type AlertSeverity = 'critical' | 'warning' | 'info';
export interface OpsAlert {
  id: string;
  severity: AlertSeverity;
  title: string;
  detail: string;
  at: number;
  link: string; // route hash
  kind: 'battery' | 'maintenance' | 'inactive' | 'cancellations' | 'driver' | 'pickup';
}

export interface VehicleLive {
  id: VehicleId;
  status: VehicleStatus;
  lat: number;
  lng: number;
  soc: number; // state of charge 0–100
  updatedAt: number;
  tripId: BookingId | null;
  lastActiveAt: number;
}

export interface DateRange {
  preset: 'today' | '7d' | '30d' | 'custom';
  from: number;
  to: number;
}
