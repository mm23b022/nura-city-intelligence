import type { VehicleModel, Zone } from '../types';

// Illustrative demo zones in Chennai. These are NOT confirmed NURA operating territories.
// `demand` is a relative demo weight; `supply` is the share of the fleet assigned there (deliberately uneven so
// the Zone & Expansion page has real gaps to show).
export const ZONES: (Zone & { supply: number; landmarks: string[] })[] = [
  { id: 'adyar', name: 'Adyar', lat: 13.0012, lng: 80.2565, radiusKm: 2.4, demand: 1.15, supply: 1.2, landmarks: ['Adyar Signal', 'Gandhi Nagar', 'Besant Nagar Beach', 'Kasturba Nagar', 'Indira Nagar'] },
  { id: 'velachery', name: 'Velachery', lat: 12.9815, lng: 80.218, radiusKm: 2.6, demand: 1.25, supply: 1.25, landmarks: ['Phoenix Mall', 'Velachery MRTS', 'Vijaya Nagar', 'Baby Nagar', 'Taramani Link Road'] },
  { id: 'tnagar', name: 'T. Nagar', lat: 13.0418, lng: 80.2341, radiusKm: 2.0, demand: 1.4, supply: 1.25, landmarks: ['Pondy Bazaar', 'Ranganathan Street', 'Panagal Park', 'Usman Road', 'Mambalam Station'] },
  { id: 'guindy', name: 'Guindy', lat: 13.0067, lng: 80.2206, radiusKm: 2.2, demand: 1.0, supply: 1.15, landmarks: ['Guindy Metro', 'Industrial Estate', 'Kathipara Junction', 'Olympia Tech Park', 'Race Course Road'] },
  { id: 'annanagar', name: 'Anna Nagar', lat: 13.085, lng: 80.2101, radiusKm: 2.5, demand: 1.1, supply: 1.05, landmarks: ['Anna Nagar Tower', 'Thirumangalam Metro', 'Shanthi Colony', '2nd Avenue', 'VR Mall'] },
  { id: 'mylapore', name: 'Mylapore', lat: 13.0339, lng: 80.2619, radiusKm: 1.8, demand: 1.0, supply: 0.95, landmarks: ['Kapaleeshwarar Temple', 'Luz Corner', 'Mandaveli', 'RK Mutt Road', 'Santhome Church'] },
  { id: 'porur', name: 'Porur', lat: 13.0382, lng: 80.1565, radiusKm: 2.8, demand: 0.85, supply: 0.6, landmarks: ['Porur Junction', 'Ramachandra Hospital', 'Valasaravakkam', 'Iyyappanthangal', 'DLF IT Park'] },
  { id: 'tambaram', name: 'Tambaram', lat: 12.9249, lng: 80.1, radiusKm: 3.2, demand: 0.9, supply: 0.55, landmarks: ['Tambaram Station', 'Chromepet', 'MCC College', 'Selaiyur', 'Camp Road'] },
  { id: 'perungudi', name: 'Perungudi', lat: 12.9653, lng: 80.2461, radiusKm: 2.2, demand: 0.95, supply: 0.95, landmarks: ['Perungudi MRTS', 'OMR Toll', 'Kandanchavadi', 'Thoraipakkam', 'World Trade Center'] },
  { id: 'sholinganallur', name: 'Sholinganallur', lat: 12.901, lng: 80.2279, radiusKm: 3.0, demand: 1.05, supply: 0.7, landmarks: ['Sholinganallur Junction', 'ELCOT SEZ', 'Karapakkam', 'Semmancheri', 'Navalur Link'] },
];

export const ZONE_BY_ID = Object.fromEntries(ZONES.map((z) => [z.id, z]));

// Demo specifications (approximate, for illustration only).
export const MODELS: VehicleModel[] = [
  { name: 'Mahindra Treo', batteryKwh: 7.4, ratedRangeKm: 130, motorKw: 8, seats: 3, topSpeed: 55 },
  { name: 'Piaggio Ape E-City', batteryKwh: 8.0, ratedRangeKm: 140, motorKw: 7.5, seats: 3, topSpeed: 50 },
  { name: 'Bajaj RE E-TEC 9.0', batteryKwh: 8.9, ratedRangeKm: 170, motorKw: 7.5, seats: 3, topSpeed: 45 },
  { name: 'TVS King EV Max', batteryKwh: 9.2, ratedRangeKm: 165, motorKw: 11, seats: 3, topSpeed: 60 },
];

export const CHARGING_HUBS: { name: string; zoneId: string }[] = [
  { name: 'NURA Depot – Guindy', zoneId: 'guindy' },
  { name: 'Velachery Hub', zoneId: 'velachery' },
  { name: 'Perungudi Hub', zoneId: 'perungudi' },
  { name: 'Anna Nagar Hub', zoneId: 'annanagar' },
  { name: 'Porur Hub', zoneId: 'porur' },
  { name: 'Tambaram Hub', zoneId: 'tambaram' },
  { name: 'Adyar Hub', zoneId: 'adyar' },
];

export const SERVICE_CENTRES = ['NURA Depot Workshop – Guindy', 'EV Care Centre – Velachery', 'Partner Service – Ambattur', 'Partner Service – Tambaram'];

export const FIRST_NAMES_M = ['Murugan', 'Senthil', 'Karthik', 'Saravanan', 'Rajesh', 'Vignesh', 'Arun', 'Manikandan', 'Balaji', 'Prakash', 'Suresh', 'Ramesh', 'Selvam', 'Dinesh', 'Gopi', 'Ilango', 'Anbu', 'Velu', 'Siva', 'Ganesh', 'Hari', 'Jagan', 'Kathir', 'Logesh', 'Naveen', 'Pandi', 'Raja', 'Sathish', 'Thiru', 'Udhay', 'Vasanth', 'Yuvaraj', 'Ezhil', 'Bharath', 'Elango', 'Muthu', 'Kannan', 'Sekar', 'Ravi', 'Sundar'];
export const FIRST_NAMES_F = ['Lakshmi', 'Kavitha', 'Revathi', 'Selvi', 'Priya', 'Meena', 'Anitha'];
export const INITIALS = ['R', 'S', 'K', 'M', 'P', 'V', 'A', 'G', 'T', 'N', 'B', 'J'];

export const RTO = ['01', '02', '03', '04', '05', '06', '07', '09', '10', '11', '12', '14', '18', '22', '85'];

/** Relative ride demand by hour of day (IST). */
export const DEMAND_BY_HOUR = [0.25, 0.15, 0.1, 0.1, 0.15, 0.35, 0.7, 1.1, 1.35, 1.2, 1.0, 0.9, 0.95, 0.9, 0.85, 0.9, 1.05, 1.3, 1.4, 1.25, 1.0, 0.75, 0.55, 0.4];

/** Illustrative business assumptions used by the Finance page. Shown in the UI. */
export const ASSUMPTIONS = {
  driverShare: 0.65, // drivers keep 65% of the fare
  baseFare: 40, // first 1.8 km
  baseKm: 1.8,
  perKm: 18,
  chargingCostPerKwh: 9.5, // ₹ per kWh incl. demand charges
  fixedCostPerVehicleDay: 135, // insurance, parking, telematics, depot (₹/vehicle/day)
  efficiencyLoss: 0.1, // charger losses
};
