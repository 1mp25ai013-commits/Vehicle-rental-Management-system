import { addDaysIso, parseIsoDateUtc, roundCurrency } from './dates';
import { FLEET_HUB_OPTIONS } from './gps';
import {
  buildDualPenaltyMessages,
  buildVehicleQrToken,
  computeLoyaltyTier,
  createDefaultConditionChecklist,
  FLEET_OWNER_PROFILE,
  getSecurityDeposit,
} from './operations';
import type {
  CustomerLoyaltyAccount,
  FailedBookingAttempt,
  IssuedDrivingLicense,
  IssueRefundClaim,
  LostFoundItem,
  PenaltyRecord,
  PersistedFleetPayload,
  RentalAgreementRecord,
  TransportOrder,
  VehicleRecord,
  WaitingListEntry,
} from './types';
import {
  hydrateVehicle,
  PHOTO_ADV_MOTO_SAND,
  PHOTO_BASIC_BALENO,
  PHOTO_BASIC_SWIFT,
  PHOTO_BASIC_TALLBOY_WHITE,
  PHOTO_BIKE_COMMUTER_BLACK,
  PHOTO_COMMERCIAL_PICKUP_WHITE,
  PHOTO_COMPACT_HATCH_SILVER,
  PHOTO_COMPACT_SEDAN_WHITE,
  PHOTO_EV_ALT,
  PHOTO_EV_NEXON,
  PHOTO_EV_SCOOTER_TEAL,
  PHOTO_HERO_COUPE_GT,
  PHOTO_MIDSIZE_SUV_WHITE,
  PHOTO_MOTO_ALT,
  PHOTO_MOTO_ENFIELD,
  PHOTO_MOTO_SPORT,
  PHOTO_MPV_SILVER,
  PHOTO_PICKUP_HILUX,
  PHOTO_PICKUP_VCROSS,
  PHOTO_SCOOTER_GREY,
  PHOTO_SEDAN,
  PHOTO_SEDAN_DARK,
  PHOTO_SPORTS_911,
  PHOTO_SPORTS_M4,
  PHOTO_SUV_ALT,
  PHOTO_SUV_COMPACT_BRONZE,
  PHOTO_SUV_THAR,
  PHOTO_SUV_XUV,
} from './vehicles';

export const CURRENT_PHOTO_REVISION = 3;

const H = FLEET_HUB_OPTIONS;

function hubAt(index: number): string {
  // Weight first 4 Bengaluru hubs slightly higher while stocking every Karnataka city hub
  if (index % 3 === 0) return H[index % 4];
  return H[index % H.length];
}

function shiftMonthsClamped(todayIso: string, monthOffset: number, dayOfMonth: number): string {
  const base = new Date(parseIsoDateUtc(todayIso));
  const targetYear = base.getUTCFullYear();
  const targetMonth = base.getUTCMonth() + monthOffset;
  const maxDay = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  const dt = new Date(Date.UTC(targetYear, targetMonth, Math.min(dayOfMonth, maxDay)));
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function createSeedFleet(today: string): PersistedFleetPayload {
  const basicRows: [
    string,
    string,
    string,
    string,
    number,
    number,
    number,
    'Manual' | 'Automatic',
    number,
    string,
    boolean?,
  ][] = [
    ['veh-bas-01', 'KA 01 SW 1012', 'Maruti Suzuki', 'Swift LXi Splendid Silver', 2024, 1100, 18420, 'Manual', 24.8, PHOTO_COMPACT_HATCH_SILVER],
    ['veh-bas-02', 'KA 02 WR 1045', 'Maruti Suzuki', 'Wagon R LXi Superior White', 2024, 980, 15210, 'Manual', 24.4, PHOTO_BASIC_TALLBOY_WHITE],
    ['veh-bas-03', 'KA 03 BL 1089', 'Maruti Suzuki', 'Baleno Sigma Silver-Blue', 2024, 1350, 19840, 'Manual', 22.4, PHOTO_BASIC_BALENO],
    ['veh-bas-04', 'KA 04 SW 1124', 'Maruti Suzuki', 'Swift VXi Splendid Silver', 2025, 1250, 11400, 'Manual', 24.8, PHOTO_COMPACT_HATCH_SILVER],
    ['veh-bas-05', 'KA 05 WR 1178', 'Maruti Suzuki', 'Wagon R ZXi+ AGS White', 2025, 1250, 29350, 'Automatic', 24.4, PHOTO_BASIC_TALLBOY_WHITE],
    ['veh-bas-06', 'KA 51 BL 1215', 'Maruti Suzuki', 'Baleno Delta MT Silver-Blue', 2024, 1450, 16900, 'Manual', 22.4, PHOTO_BASIC_BALENO],
    ['veh-bas-07', 'KA 53 SW 1258', 'Maruti Suzuki', 'Swift VXi(O) Silver', 2025, 1320, 14120, 'Manual', 24.8, PHOTO_COMPACT_HATCH_SILVER],
    ['veh-bas-08', 'KA 09 WR 1302', 'Maruti Suzuki', 'Wagon R VXi AMT White', 2024, 1180, 21700, 'Automatic', 25.2, PHOTO_BASIC_TALLBOY_WHITE],
    ['veh-bas-09', 'KA 19 SR 1347', 'Maruti Suzuki', 'Swift VXi Red Dual-Tone', 2025, 1480, 9620, 'Manual', 24.8, PHOTO_BASIC_SWIFT],
    ['veh-bas-10', 'KA 25 WR 1390', 'Maruti Suzuki', 'Wagon R VXi CNG White', 2024, 1150, 38980, 'Manual', 33.4, PHOTO_BASIC_TALLBOY_WHITE],
    ['veh-bas-11', 'KA 22 BL 1433', 'Maruti Suzuki', 'Baleno Delta AGS Silver-Blue', 2024, 1550, 17450, 'Automatic', 22.9, PHOTO_BASIC_BALENO],
    ['veh-bas-12', 'KA 14 SW 1476', 'Maruti Suzuki', 'Swift VXi CNG Silver', 2025, 1280, 13800, 'Manual', 32.8, PHOTO_COMPACT_HATCH_SILVER],
    ['veh-bas-13', 'KA 20 SR 1519', 'Maruti Suzuki', 'Swift ZXi MT Red Dual-Tone', 2025, 1580, 16210, 'Manual', 24.8, PHOTO_BASIC_SWIFT],
    ['veh-bas-14', 'KA 01 SW 1562', 'Maruti Suzuki', 'Swift ZXi+ Red Dual-Tone', 2025, 1650, 12300, 'Manual', 24.8, PHOTO_BASIC_SWIFT],
    ['veh-bas-15', 'KA 03 DZ 1605', 'Maruti Suzuki', 'Swift ZXi AMT Silver', 2025, 1520, 14780, 'Automatic', 25.7, PHOTO_COMPACT_HATCH_SILVER],
    ['veh-bas-16', 'KA 05 BL 1648', 'Maruti Suzuki', 'Baleno Alpha AGS Silver-Blue', 2025, 1750, 15620, 'Automatic', 22.9, PHOTO_BASIC_BALENO],
    ['veh-bas-17', 'KA 17 BL 1691', 'Maruti Suzuki', 'Baleno Zeta MT Silver-Blue', 2025, 1600, 10850, 'Manual', 22.4, PHOTO_BASIC_BALENO],
    ['veh-bas-18', 'KA 34 BL 1734', 'Maruti Suzuki', 'Baleno Zeta CNG Silver-Blue', 2024, 1580, 19100, 'Manual', 30.6, PHOTO_BASIC_BALENO],
    ['veh-bas-19', 'KA 32 WR 1777', 'Maruti Suzuki', 'Wagon R ZXi 1.2L White', 2025, 1220, 11900, 'Manual', 23.6, PHOTO_BASIC_TALLBOY_WHITE],
    ['veh-bas-20', 'KA 12 SR 1820', 'Maruti Suzuki', 'Swift ZXi+ AMT Red Dual-Tone', 2025, 1720, 13410, 'Automatic', 25.7, PHOTO_BASIC_SWIFT],
    ['veh-bas-21', 'KA 06 SW 1863', 'Maruti Suzuki', 'Swift ZXi+ DualJet Silver', 2025, 1600, 8920, 'Automatic', 25.7, PHOTO_COMPACT_HATCH_SILVER],
    ['veh-bas-22', 'KA 02 SR 1906', 'Maruti Suzuki', 'Swift Blitz Edition Red', 2025, 1690, 7450, 'Automatic', 25.7, PHOTO_BASIC_SWIFT],
  ];

  const sedanRows: [
    string,
    string,
    string,
    string,
    number,
    number,
    number,
    'Automatic' | 'Manual',
    'Petrol' | 'Hybrid' | 'Diesel' | 'Electric',
    string,
    boolean?,
  ][] = [
    ['veh-sed-01', 'KA 01 DZ 2011', 'Maruti Suzuki', 'Dzire LXi Pearl White', 2024, 1650, 26100, 'Manual', 'Petrol', PHOTO_COMPACT_SEDAN_WHITE],
    ['veh-sed-02', 'KA 03 DZ 2054', 'Maruti Suzuki', 'Dzire VXi MT Pearl White', 2025, 1750, 6800, 'Manual', 'Petrol', PHOTO_COMPACT_SEDAN_WHITE],
    ['veh-sed-03', 'KA 05 DZ 2097', 'Maruti Suzuki', 'Dzire ZXi+ AGS Pearl White', 2025, 1950, 14600, 'Automatic', 'Petrol', PHOTO_COMPACT_SEDAN_WHITE],
    ['veh-sed-04', 'KA 02 BM 2140', 'BMW', '330Li M Sport Grey', 2025, 9200, 12950, 'Automatic', 'Petrol', PHOTO_SEDAN_DARK],
    ['veh-sed-05', 'KA 04 MC 2183', 'Mercedes-Benz', 'E-Class E 200 Silver', 2025, 10800, 9450, 'Automatic', 'Hybrid', PHOTO_SEDAN],
    ['veh-sed-06', 'KA 09 BM 2226', 'BMW', '320Ld M Sport Grey', 2025, 9600, 11200, 'Automatic', 'Diesel', PHOTO_SEDAN_DARK],
    ['veh-sed-07', 'KA 19 DZ 2269', 'Maruti Suzuki', 'Dzire VXi AMT Pearl White', 2025, 1850, 15800, 'Automatic', 'Petrol', PHOTO_COMPACT_SEDAN_WHITE],
    ['veh-sed-08', 'KA 51 BM 2312', 'BMW', '330Li Iconic Edition Grey', 2024, 9800, 29450, 'Automatic', 'Petrol', PHOTO_SEDAN_DARK],
    ['veh-sed-09', 'KA 01 MC 2355', 'Mercedes-Benz', 'E-Class E 220d LWB Silver', 2025, 11400, 13400, 'Automatic', 'Diesel', PHOTO_SEDAN],
    ['veh-sed-10', 'KA 03 PS 2398', 'Polestar', '4 Long Range Fastback EV', 2025, 8600, 5600, 'Automatic', 'Electric', PHOTO_EV_ALT, true],
    ['veh-sed-11', 'MH 01 MC 2441', 'Mercedes-Benz', 'E-Class E 350d AMG Silver', 2025, 12500, 10200, 'Automatic', 'Diesel', PHOTO_SEDAN],
    ['veh-sed-12', 'MH 02 BM 2484', 'BMW', '330Li Shadowline Grey', 2025, 10200, 8150, 'Automatic', 'Petrol', PHOTO_SEDAN_DARK],
    ['veh-sed-13', 'KA 01 BM 2527', 'BMW', '330Li M Sport Pro Grey', 2025, 10500, 7400, 'Automatic', 'Petrol', PHOTO_SEDAN_DARK],
    ['veh-sed-14', '25 BH 2570 AA', 'Mercedes-Benz', 'E-Class E 450 4MATIC Silver', 2025, 13800, 6200, 'Automatic', 'Hybrid', PHOTO_SEDAN],
  ];

  const suvRows: [
    string,
    string,
    string,
    string,
    number,
    number,
    number,
    number,
    'AWD' | '4WD' | 'FWD',
    number,
    string,
  ][] = [
    ['veh-suv-01', 'KA 01 BZ 3014', 'Maruti Suzuki', 'Brezza LXi Splendid Bronze', 2025, 2100, 12800, 5, 'FWD', 1000, PHOTO_SUV_COMPACT_BRONZE],
    ['veh-suv-02', 'KA 02 BZ 3057', 'Maruti Suzuki', 'Brezza VXi Hybrid Bronze', 2025, 2250, 10450, 5, 'FWD', 1050, PHOTO_SUV_COMPACT_BRONZE],
    ['veh-suv-03', 'KA 03 BZ 3100', 'Maruti Suzuki', 'Brezza ZXi MT Bronze', 2024, 2350, 18900, 5, 'FWD', 1100, PHOTO_SUV_COMPACT_BRONZE],
    ['veh-suv-04', 'KA 04 BZ 3143', 'Maruti Suzuki', 'Brezza ZXi+ AT Bronze', 2025, 2550, 9740, 5, 'FWD', 1100, PHOTO_SUV_COMPACT_BRONZE],
    ['veh-suv-05', 'KA 05 XV 3186', 'Mahindra', 'XUV700 MX 7-Seater Silver', 2024, 3800, 24100, 7, 'FWD', 1900, PHOTO_MPV_SILVER],
    ['veh-suv-06', 'KA 09 SF 3229', 'Hyundai', 'Santa Fe Prestige White', 2025, 5400, 15200, 7, 'FWD', 2000, PHOTO_MIDSIZE_SUV_WHITE],
    ['veh-suv-07', 'KA 19 SR 3272', 'Kia', 'Sorento Prestige 7S Graphite', 2025, 4900, 11600, 7, 'FWD', 2000, PHOTO_SUV_ALT],
    ['veh-suv-08', 'KA 25 XV 3315', 'Mahindra', 'XUV700 AX5 Select Silver', 2025, 4100, 9950, 7, 'FWD', 2000, PHOTO_MPV_SILVER],
    ['veh-suv-09', 'KA 22 XV 3358', 'Mahindra', 'XUV700 AX5 7S Midnight Blue', 2025, 4150, 8120, 7, 'FWD', 2000, PHOTO_SUV_XUV],
    ['veh-suv-10', 'KA 14 SR 3401', 'Kia', 'Sorento GT-Line AWD Graphite', 2025, 5300, 13700, 7, 'AWD', 2200, PHOTO_SUV_ALT],
    ['veh-suv-11', 'KA 20 TR 3444', 'Mahindra', 'Thar Roxx MX3 Matte Black', 2025, 3650, 4800, 5, '4WD', 1800, PHOTO_SUV_THAR],
    ['veh-suv-12', 'KA 17 XV 3487', 'Mahindra', 'XUV700 AX7 AT Dazzling Silver', 2025, 4450, 22400, 7, 'FWD', 2100, PHOTO_MPV_SILVER],
    ['veh-suv-13', 'KA 01 SF 3530', 'Hyundai', 'Santa Fe Signature Hybrid White', 2025, 5900, 10800, 7, 'AWD', 2200, PHOTO_MIDSIZE_SUV_WHITE],
    ['veh-suv-14', 'KA 03 SF 3573', 'Hyundai', 'Santa Fe Calligraphy AWD White', 2025, 6400, 19350, 7, 'AWD', 2400, PHOTO_MIDSIZE_SUV_WHITE],
    ['veh-suv-15', 'KA 05 SR 3616', 'Kia', 'Sorento X-Line AWD Graphite', 2025, 5600, 14600, 7, 'AWD', 2300, PHOTO_SUV_ALT],
    ['veh-suv-16', 'KA 12 TR 3659', 'Mahindra', 'Thar Roxx MX5 4×4 Black', 2024, 3950, 11400, 5, '4WD', 1900, PHOTO_SUV_THAR],
    ['veh-suv-17', 'KA 01 TH 3702', 'Mahindra', 'Thar Roxx AX7L 4×4 Black', 2025, 4400, 12900, 5, '4WD', 2000, PHOTO_SUV_THAR],
    ['veh-suv-18', 'KA 03 XV 3745', 'Mahindra', 'XUV700 AX7 Diesel Midnight Blue', 2025, 4600, 18750, 7, 'AWD', 2200, PHOTO_SUV_XUV],
    ['veh-suv-19', 'KA 51 XV 3788', 'Mahindra', 'XUV700 AX7L AWD Midnight Blue', 2025, 4800, 21100, 7, 'AWD', 2200, PHOTO_SUV_XUV],
    ['veh-suv-20', 'KA 01 XV 3831', 'Mahindra', 'XUV700 AX7L 7S Dazzling Silver', 2025, 4850, 16500, 7, 'AWD', 2200, PHOTO_MPV_SILVER],
  ];

  const evRows: [string, string, string, string, number, number, number, number, number, 'CCS2' | 'Type 2', string][] = [
    ['veh-ev-01', 'KA 01 EV 4012', 'Tata', 'Nexon.ev Fearless+ MR White', 2025, 2500, 6820, 325, 30, 'CCS2', PHOTO_EV_NEXON],
    ['veh-ev-02', 'KA 03 EV 4055', 'Tata', 'Nexon.ev Empowered+ LR White', 2025, 2800, 11400, 489, 45, 'CCS2', PHOTO_EV_NEXON],
    ['veh-ev-03', 'KA 05 EV 4098', 'Polestar', '4 Long Range Single Motor EV', 2025, 8400, 5200, 620, 100, 'CCS2', PHOTO_EV_ALT],
    ['veh-ev-04', 'KA 51 EV 4141', 'Polestar', '4 Long Range Dual Motor AWD', 2025, 9600, 14200, 590, 100, 'CCS2', PHOTO_EV_ALT],
  ];

  const sportsRows: [string, string, string, string, number, number, number, number, number, 'RWD' | 'AWD', string][] = [
    ['veh-spt-01', 'KA 01 AM 0007', 'Aston Martin', 'DB11 V8 Coupe Steel Blue', 2025, 44000, 3420, 528, 3.9, 'RWD', PHOTO_HERO_COUPE_GT],
    ['veh-spt-02', 'MH 01 LH 5024', 'Lamborghini', 'Huracán Tecnica Matte Gold', 2025, 58000, 4800, 640, 3.2, 'RWD', PHOTO_SPORTS_M4],
    ['veh-spt-03', 'KA 03 PC 5067', 'Porsche', '911 Carrera T Carmine Red', 2025, 34000, 6100, 385, 4.0, 'RWD', PHOTO_SPORTS_911],
    ['veh-spt-04', 'MH 02 AM 5110', 'Aston Martin', 'DB11 Shadow Edition Blue', 2024, 46000, 7450, 528, 3.8, 'RWD', PHOTO_HERO_COUPE_GT],
    ['veh-spt-05', 'KA 01 LH 5153', 'Lamborghini', 'Huracán Tecnica LP 640-2 Gold', 2025, 62000, 3850, 640, 3.2, 'RWD', PHOTO_SPORTS_M4],
    ['veh-spt-06', 'DL 01 LH 5196', 'Lamborghini', 'Huracán EVO Oro Elios Gold', 2024, 54000, 6700, 610, 3.3, 'RWD', PHOTO_SPORTS_M4],
    ['veh-spt-07', 'KA 05 PC 0911', 'Porsche', '911 Carrera S Carmine Red', 2025, 39000, 4120, 473, 3.3, 'RWD', PHOTO_SPORTS_911],
    ['veh-spt-08', 'MH 01 AM 5282', 'Aston Martin', 'DB11 AMR V12 Steel Blue', 2025, 49000, 3980, 630, 3.5, 'RWD', PHOTO_HERO_COUPE_GT],
    ['veh-spt-09', '25 BH 5325 LH', 'Lamborghini', 'Huracán Tecnica Track Gold', 2025, 65000, 2900, 640, 3.1, 'AWD', PHOTO_SPORTS_M4],
    ['veh-spt-10', 'KA 01 PC 5368', 'Porsche', '911 Carrera GTS Carmine Red', 2025, 45000, 2150, 532, 3.0, 'AWD', PHOTO_SPORTS_911],
  ];

  const motoRows: [string, string, string, string, number, number, number, number, boolean, boolean, string, boolean?][] = [
    ['veh-bik-01', 'KA 01 OL 6011', 'Ola Electric', 'S1 Air Matte Jet Grey', 2025, 450, 14200, 110, true, true, PHOTO_SCOOTER_GREY, true],
    ['veh-bik-02', 'KA 02 OL 6054', 'Ola Electric', 'S1 Pro Gen 2 Jet Grey', 2025, 520, 11800, 125, true, true, PHOTO_SCOOTER_GREY, true],
    ['veh-bik-03', 'KA 03 OL 6097', 'Ola Electric', 'S1 Pro+ 4 kWh Jet Grey', 2025, 560, 13100, 125, true, true, PHOTO_SCOOTER_GREY, true],
    ['veh-bik-04', 'KA 04 AT 6140', 'Ather', '450X 3.7 kWh Slate Teal', 2025, 580, 7400, 125, true, true, PHOTO_EV_SCOOTER_TEAL, true],
    ['veh-bik-05', 'KA 05 AT 6183', 'Ather', '450X 2.9 kWh Slate Teal', 2025, 520, 8900, 125, true, true, PHOTO_EV_SCOOTER_TEAL, true],
    ['veh-bik-06', 'KA 09 AT 6226', 'Ather', '450S Pro Pack Slate Teal', 2025, 490, 6200, 110, true, true, PHOTO_EV_SCOOTER_TEAL, true],
    ['veh-bik-07', 'KA 19 AT 6269', 'Ather', '450 Apex Teal Edition', 2025, 620, 5400, 125, true, true, PHOTO_EV_SCOOTER_TEAL, true],
    ['veh-bik-08', 'KA 25 PL 6312', 'Bajaj', 'Pulsar N150 Brooklyn Black', 2025, 650, 19500, 149, false, true, PHOTO_BIKE_COMMUTER_BLACK],
    ['veh-bik-09', 'KA 22 PL 6355', 'Bajaj', 'Pulsar N160 Dual-ABS Black', 2025, 780, 12400, 165, false, true, PHOTO_BIKE_COMMUTER_BLACK],
    ['veh-bik-10', 'KA 14 PL 6398', 'Bajaj', 'Pulsar N250 USD Black', 2025, 920, 10600, 249, false, true, PHOTO_BIKE_COMMUTER_BLACK],
    ['veh-bik-11', 'KA 20 KZ 6441', 'Kawasaki', 'Z650 ABS Matte Black', 2025, 2400, 11200, 649, true, true, PHOTO_MOTO_ALT],
    ['veh-bik-12', 'KA 12 HM 6484', 'Royal Enfield', 'Himalayan 411 Dune Sand', 2024, 1350, 9800, 411, true, true, PHOTO_ADV_MOTO_SAND],
    ['veh-bik-13', 'KA 01 IN 6527', 'Royal Enfield', 'Interceptor 650 Canyon Red', 2025, 1750, 8200, 648, false, true, PHOTO_MOTO_ENFIELD],
    ['veh-bik-14', 'KA 03 KZ 6570', 'Kawasaki', 'Z650 Touring Pack Black', 2025, 2550, 19400, 649, true, true, PHOTO_MOTO_ALT],
    ['veh-bik-15', 'KA 05 HM 6613', 'Royal Enfield', 'Himalayan 411 Touring Sand', 2024, 1450, 9100, 411, true, true, PHOTO_ADV_MOTO_SAND],
    ['veh-bik-16', 'KA 51 IN 6656', 'Royal Enfield', 'Interceptor 650 Twin Red', 2025, 1850, 7600, 648, false, true, PHOTO_MOTO_ENFIELD],
    ['veh-bik-17', 'KA 01 TR 6699', 'Triumph', 'Street Triple 765 RS Orange', 2025, 3600, 5800, 765, false, true, PHOTO_MOTO_SPORT],
    ['veh-bik-18', 'TN 09 TR 6742', 'Triumph', 'Street Triple 765 RS Track', 2025, 3900, 4200, 765, false, true, PHOTO_MOTO_SPORT],
  ];

  const pickupRows: [string, string, string, string, number, number, number, number, '4WD' | '2WD' | 'AWD', number, string][] = [
    ['veh-pku-01', 'KA 01 BP 7011', 'Mahindra', 'Bolero Pik-Up 1.3T White', 2024, 2100, 28600, 1300, '2WD', 2525, PHOTO_COMMERCIAL_PICKUP_WHITE],
    ['veh-pku-02', 'KA 02 BP 7054', 'Mahindra', 'Bolero Pik-Up FB 1.5T White', 2024, 2250, 34100, 1500, '2WD', 2645, PHOTO_COMMERCIAL_PICKUP_WHITE],
    ['veh-pku-03', 'KA 04 BP 7097', 'Mahindra', 'Bolero Pik-Up ExtraStrong White', 2025, 2400, 21800, 1700, '2WD', 2680, PHOTO_COMMERCIAL_PICKUP_WHITE],
    ['veh-pku-04', 'KA 06 BP 7140', 'Mahindra', 'Bolero Pik-Up 1.7T ExtraLong', 2024, 2500, 39250, 1700, '2WD', 2765, PHOTO_COMMERCIAL_PICKUP_WHITE],
    ['veh-pku-05', 'KA 17 DM 7183', 'Isuzu', 'D-Max S-Cab Z Utility Grey', 2024, 3400, 27400, 935, '2WD', 1485, PHOTO_PICKUP_VCROSS],
    ['veh-pku-06', 'KA 12 DM 7226', 'Isuzu', 'D-Max Hi-Lander Crew Grey', 2025, 3700, 19600, 880, '2WD', 1495, PHOTO_PICKUP_VCROSS],
    ['veh-pku-07', 'KA 14 DM 7269', 'Isuzu', 'D-Max V-Cross Z MT 4WD', 2025, 4400, 16900, 1000, '4WD', 1495, PHOTO_PICKUP_VCROSS],
    ['veh-pku-08', 'KA 25 DM 7312', 'Isuzu', 'D-Max V-Cross Z AT 4WD', 2025, 4650, 18200, 1000, '4WD', 1495, PHOTO_PICKUP_VCROSS],
    ['veh-pku-09', 'KA 22 HX 7355', 'Toyota', 'Hilux Std MT 4×4 White', 2025, 5400, 15400, 1035, '4WD', 1555, PHOTO_PICKUP_HILUX],
    ['veh-pku-10', 'KA 19 VC 7398', 'Isuzu', 'D-Max V-Cross Z Prestige 4WD', 2025, 4900, 13800, 1000, '4WD', 1495, PHOTO_PICKUP_VCROSS],
    ['veh-pku-11', 'KA 01 HX 7441', 'Toyota', 'Hilux Rollbar 4×4 Pearl White', 2025, 5800, 12100, 1035, '4WD', 1555, PHOTO_PICKUP_HILUX],
    ['veh-pku-12', 'KA 53 HX 7484', 'Toyota', 'Hilux High AT 4×4 Pearl White', 2025, 6200, 9600, 1035, '4WD', 1555, PHOTO_PICKUP_HILUX],
  ];

  const vehicles: VehicleRecord[] = [];
  let seq = 0;

  for (const [id, plate, make, model, year, rate, odo, trans, kmpl, img, isEv] of basicRows) {
    vehicles.push({
      id,
      category: 'basic',
      plateNumber: plate,
      make,
      model,
      year,
      dailyRate: rate,
      odometerKm: odo,
      status: 'available',
      location: hubAt(seq++),
      imageUrl: img,
      seats: 5,
      transmission: trans,
      mileageKmpl: kmpl,
      dailyKmLimit: 240,
      extraKmRate: 9,
      speedLimitKmh: 80,
      currentSpeedKmh: 0,
      nextServiceOdometerKm:
        id === 'veh-bas-05' ? 30_000 : id === 'veh-bas-10' ? 39_500 : Math.ceil((odo + 3500) / 10_000) * 10_000,
      qrCodeToken: buildVehicleQrToken(id, plate),
      ...(isEv ? { isElectricPlate: true } : {}),
    });
  }

  for (const [id, plate, make, model, year, rate, odo, trans, fuel, img, isEv] of sedanRows) {
    vehicles.push({
      id,
      category: 'sedan',
      plateNumber: plate,
      make,
      model,
      year,
      dailyRate: rate,
      odometerKm: odo,
      status: 'available',
      location: hubAt(seq++),
      imageUrl: img,
      seats: 5,
      transmission: trans,
      fuelType: fuel,
      dailyKmLimit: 280,
      extraKmRate: 13,
      speedLimitKmh: 100,
      currentSpeedKmh: 0,
      nextServiceOdometerKm: id === 'veh-sed-08' ? 30_000 : Math.ceil((odo + 3500) / 10_000) * 10_000,
      qrCodeToken: buildVehicleQrToken(id, plate),
      ...(isEv ? { isElectricPlate: true } : {}),
    });
  }

  for (const [id, plate, make, model, year, rate, odo, seats, drive, tow, img] of suvRows) {
    vehicles.push({
      id,
      category: 'suv',
      plateNumber: plate,
      make,
      model,
      year,
      dailyRate: rate,
      odometerKm: odo,
      status: 'available',
      location: hubAt(seq++),
      imageUrl: img,
      seats,
      drivetrain: drive,
      towCapacityKg: tow,
      dailyKmLimit: 300,
      extraKmRate: 17,
      speedLimitKmh: 100,
      currentSpeedKmh: 0,
      nextServiceOdometerKm: id === 'veh-suv-14' ? 20_000 : Math.ceil((odo + 3500) / 10_000) * 10_000,
      qrCodeToken: buildVehicleQrToken(id, plate),
    });
  }

  for (const [id, plate, make, model, year, rate, odo, rangeKm, batteryKwh, connector, img] of evRows) {
    vehicles.push({
      id,
      category: 'electric',
      plateNumber: plate,
      make,
      model,
      year,
      dailyRate: rate,
      odometerKm: odo,
      status: 'available',
      location: hubAt(seq++),
      imageUrl: img,
      isElectricPlate: true,
      rangeKm,
      batteryKwh,
      connectorType: connector,
      dailyKmLimit: null,
      extraKmRate: 0,
      speedLimitKmh: 90,
      currentSpeedKmh: 0,
      nextServiceOdometerKm: Math.ceil((odo + 5000) / 10_000) * 10_000,
      qrCodeToken: buildVehicleQrToken(id, plate),
    });
  }

  for (const [id, plate, make, model, year, rate, odo, hp, sprint, mode, img] of sportsRows) {
    vehicles.push({
      id,
      category: 'sports',
      plateNumber: plate,
      make,
      model,
      year,
      dailyRate: rate,
      odometerKm: odo,
      status: 'available',
      location: id === 'veh-spt-01' ? H[0] : hubAt(seq++),
      imageUrl: img,
      horsepowerHp: hp,
      zeroToHundredSec: sprint,
      driveMode: mode,
      dailyKmLimit: 160,
      extraKmRate: 60,
      speedLimitKmh: 120,
      currentSpeedKmh: 0,
      nextServiceOdometerKm: Math.ceil((odo + 4000) / 10_000) * 10_000,
      qrCodeToken: buildVehicleQrToken(id, plate),
    });
  }

  for (const [id, plate, make, model, year, rate, odo, cc, box, helmet, img, isEv] of motoRows) {
    vehicles.push({
      id,
      category: 'motorcycle',
      plateNumber: plate,
      make,
      model,
      year,
      dailyRate: rate,
      odometerKm: odo,
      status: 'available',
      location: hubAt(seq++),
      imageUrl: img,
      engineCc: cc,
      hasStorageCase: box,
      helmetIncluded: helmet,
      dailyKmLimit: cc <= 125 ? 160 : 200,
      extraKmRate: cc <= 125 ? 5 : 7,
      speedLimitKmh: cc <= 125 ? 60 : 80,
      currentSpeedKmh: 0,
      nextServiceOdometerKm: id === 'veh-bik-14' ? 20_000 : Math.ceil((odo + 2500) / 10_000) * 10_000,
      qrCodeToken: buildVehicleQrToken(id, plate),
      ...(isEv ? { isElectricPlate: true } : {}),
    });
  }

  for (const [id, plate, make, model, year, rate, odo, payload, drive, bed, img] of pickupRows) {
    vehicles.push({
      id,
      category: 'pickup',
      plateNumber: plate,
      make,
      model,
      year,
      dailyRate: rate,
      odometerKm: odo,
      status: 'available',
      location: hubAt(seq++),
      imageUrl: img,
      payloadKg: payload,
      drivetrain: drive,
      bedLengthMm: bed,
      dailyKmLimit: 260,
      extraKmRate: 18,
      speedLimitKmh: 80,
      currentSpeedKmh: 0,
      nextServiceOdometerKm: id === 'veh-pku-04' ? 40_000 : Math.ceil((odo + 3500) / 10_000) * 10_000,
      qrCodeToken: buildVehicleQrToken(id, plate),
    });
  }

  const byId = new Map(vehicles.map((v) => [v.id, v]));

  // Mark 4 realistic vehicles under scheduled workshop maintenance
  const maintenanceIds = ['veh-bas-10', 'veh-sed-08', 'veh-suv-16', 'veh-pku-04'];
  for (const mId of maintenanceIds) {
    const rec = byId.get(mId);
    if (!rec) continue;
    rec.status = 'maintenance';
    const items = createDefaultConditionChecklist();
    items[2] = { ...items[2], status: 'attention' };
    items[1] = { ...items[1], status: 'fault' };
    rec.conditionReport = {
      checkedAt: addDaysIso(today, -2),
      inspectorName: 'Mahesh Gowda',
      fuelLevelPercent: 45,
      grade: 'Needs Service',
      items,
      notes: 'Scheduled tyre rotation & brake pad inspection at depot bay.',
    };
  }

  const agreements: RentalAgreementRecord[] = [];
  let rntNum = 1090;

  function makeActive(spec: {
    vehicleId: string;
    name: string;
    phone: string;
    dl: string;
    dlState: string;
    email: string;
    startOffset: number;
    dueOffset: number;
    insurance: boolean;
    dest: string;
    speedKmh: number;
    qrVerified?: boolean;
    loyaltyRedeemed?: number;
  }) {
    const rec = byId.get(spec.vehicleId);
    if (!rec) return;
    const startDate = addDaysIso(today, spec.startOffset);
    const dueDate = addDaysIso(today, spec.dueOffset);
    const days = Math.max(1, spec.dueOffset - spec.startOffset);
    const instance = hydrateVehicle(rec);
    const quote = instance.calculateRentalQuote(days, spec.insurance);
    const redeemed = spec.loyaltyRedeemed ?? 0;
    const total = roundCurrency(Math.max(0, quote.totalEstimate - redeemed));

    rec.status = 'rented';
    rec.activeDestination = spec.dest;
    rec.currentSpeedKmh = spec.speedKmh;
    rec.maxRecordedSpeedKmh = Math.max(rec.maxRecordedSpeedKmh ?? 0, spec.speedKmh);

    agreements.push({
      id: `RNT-${rntNum--}`,
      vehicleId: rec.id,
      vehicleLabel: instance.displayName,
      vehiclePlate: rec.plateNumber,
      vehicleClass: instance.className,
      vehicleCategory: rec.category,
      ...(instance.isElectricPlate ? { vehicleIsElectricPlate: true } : {}),
      customerName: spec.name,
      customerPhone: spec.phone,
      licenseNumber: spec.dl,
      dlVerified: true,
      dlState: spec.dlState,
      dlValidUntil: '2039-12-31',
      dlClassCode: rec.category === 'motorcycle' ? 'MCWG' : rec.category === 'pickup' ? 'LMV-TR' : 'LMV',
      customerEmail: spec.email,
      startDate,
      dueDate,
      plannedDays: days,
      dailyRateSnapshot: rec.dailyRate,
      includeInsurance: spec.insurance,
      quotedBaseCharge: quote.baseCharge,
      quotedAdjustmentAmount: quote.adjustmentAmount,
      quotedAdjustmentLabel: quote.adjustmentLabel,
      quotedInsuranceFee: quote.insuranceFee,
      ...(redeemed > 0 ? { loyaltyPointsRedeemed: redeemed, loyaltyDiscountAmount: redeemed } : {}),
      quotedTotal: total,
      securityDepositAmount: getSecurityDeposit(rec.category),
      depositSettlementStatus: 'held',
      bookingChannel: agreements.length % 3 === 1 ? 'offline_onspot' : 'online',
      createdByRole: agreements.length % 3 === 1 ? 'owner' : 'user',
      paymentMode: agreements.length % 3 === 1 ? 'cash' : 'upi',
      ...(agreements.length % 3 === 1
        ? {
            customerAddress: '100 Feet Road, Indiranagar, Bengaluru 560038',
            idProofType: 'aadhaar' as const,
            idProofLast4: String(4102 + agreements.length * 117).slice(-4),
            emergencyContactName: 'Rajesh Kumar (Family)',
            emergencyContactPhone: '+91 98450 90112',
            counterLocation: rec.location,
            registeredByStaff: FLEET_OWNER_PROFILE.name,
            advancePaid: Math.round(total * 0.4),
            registrationSlipNo: `OFF-${rntNum + 1}`,
            handoverStatus: 'on_spot_handed_over' as const,
          }
        : {
            registrationSlipNo: `ONL-${rntNum + 1}`,
            handoverStatus: spec.qrVerified ? ('picked_up' as const) : ('awaiting_pickup' as const),
          }),
      startOdometerKm: rec.odometerKm,
      destination: spec.dest,
      ...(spec.qrVerified ? { qrPickupVerifiedAt: `${startDate}T09:15:00` } : {}),
      status: 'active',
    });
  }

  // 8 active trips (1 overdue by 2 days, 1 slightly above speed limit for telemetry inspection, 1 high-value new renter)
  makeActive({
    vehicleId: 'veh-suv-17',
    name: 'Ananya Deshmukh',
    phone: '+91 98450 21408',
    dl: 'KA01 20180044219',
    dlState: 'Karnataka',
    email: 'ananya.deshmukh@example.in',
    startOffset: -5,
    dueOffset: -2, // 2 days overdue!
    insurance: true,
    dest: 'Madikeri (Coorg), Karnataka',
    speedKmh: 62,
    qrVerified: true,
    loyaltyRedeemed: 400,
  });
  makeActive({
    vehicleId: 'veh-sed-04',
    name: 'Vikramaditya Rao',
    phone: '+91 99001 58320',
    dl: 'KA03 20170089112',
    dlState: 'Karnataka',
    email: 'vikram.rao@example.in',
    startOffset: -1,
    dueOffset: 2,
    insurance: true,
    dest: 'Mysuru, Karnataka',
    speedKmh: 108, // gently over 100 km/h limit -> visible overspeed alert
    qrVerified: true,
  });
  makeActive({
    vehicleId: 'veh-spt-05',
    name: 'Siddharth Kapoor',
    phone: '+91 98204 77611',
    dl: 'MH02 20190031405',
    dlState: 'Maharashtra',
    email: 'siddharth.kapoor@example.in',
    startOffset: 0,
    dueOffset: 3, // High-value > ₹1,00,000 by first-time renter -> medium fraud alert
    insurance: true,
    dest: 'Nandi Hills, Karnataka',
    speedKmh: 76,
    qrVerified: false,
  });
  makeActive({
    vehicleId: 'veh-bas-14',
    name: 'Meera Nair',
    phone: '+91 97412 33904',
    dl: 'KL07 20200018223',
    dlState: 'Kerala',
    email: 'meera.nair@example.in',
    startOffset: -1,
    dueOffset: 1,
    insurance: false,
    dest: 'Kempegowda International Airport, Bengaluru',
    speedKmh: 46,
    qrVerified: true,
  });
  makeActive({
    vehicleId: 'veh-suv-20',
    name: 'Karthik Reddy',
    phone: '+91 98861 44590',
    dl: 'TS09 20160072011',
    dlState: 'Telangana',
    email: 'karthik.reddy@example.in',
    startOffset: -2,
    dueOffset: 4,
    insurance: true,
    dest: 'Chikkamagaluru, Karnataka',
    speedKmh: 58,
    qrVerified: true,
    loyaltyRedeemed: 500,
  });
  makeActive({
    vehicleId: 'veh-ev-02',
    name: 'Divya Kulkarni',
    phone: '+91 96118 29043',
    dl: 'KA25 20210055091',
    dlState: 'Karnataka',
    email: 'divya.kulkarni@example.in',
    startOffset: 0,
    dueOffset: 2,
    insurance: true,
    dest: 'Electronic City, Bengaluru',
    speedKmh: 42,
    qrVerified: false,
  });
  makeActive({
    vehicleId: 'veh-bik-15',
    name: 'Arjun Shetty',
    phone: '+91 94482 61239',
    dl: 'KA19 20190061234',
    dlState: 'Karnataka',
    email: 'arjun.shetty@example.in',
    startOffset: -1,
    dueOffset: 3,
    insurance: true,
    dest: 'Gokarna, Karnataka',
    speedKmh: 52,
    qrVerified: true,
  });
  makeActive({
    vehicleId: 'veh-pku-10',
    name: 'Prashanth Hegde',
    phone: '+91 98441 72815',
    dl: 'KA20 20150029448',
    dlState: 'Karnataka',
    email: 'prashanth.hegde@example.in',
    startOffset: -2,
    dueOffset: 1,
    insurance: true,
    dest: 'Sakleshpur, Karnataka',
    speedKmh: 49,
    qrVerified: true,
  });

  // 3 cancelled agreements (populates Receiving Orders donut & Bookings > Cancelled tab)
  const cancelledSpecs = [
    {
      vehicleId: 'veh-sed-03',
      name: 'Nikhil Joshi',
      phone: '+91 98456 80214',
      dl: 'MH12 20180077412',
      email: 'nikhil.joshi@example.in',
      days: 3,
      feePct: 10,
      reason: 'Flight rescheduled at Kempegowda Airport',
      offset: -3,
    },
    {
      vehicleId: 'veh-suv-14',
      name: 'Shruti Menon',
      phone: '+91 97390 14822',
      dl: 'KL01 20200033491',
      email: 'shruti.menon@example.in',
      days: 4,
      feePct: 0,
      reason: 'Cancelled 72 hours prior — plan changed',
      offset: -7,
    },
    {
      vehicleId: 'veh-bik-16',
      name: 'Deepak Verma',
      phone: '+91 99802 65109',
      dl: 'DL03 20190049811',
      email: 'deepak.verma@example.in',
      days: 2,
      feePct: 25,
      reason: 'Heavy monsoon forecast on Shiradi Ghat',
      offset: -12,
    },
  ];

  for (const c of cancelledSpecs) {
    const rec = byId.get(c.vehicleId)!;
    const inst = hydrateVehicle(rec);
    const quote = inst.calculateRentalQuote(c.days, true);
    const fee = roundCurrency(quote.totalEstimate * (c.feePct / 100));
    const refund = roundCurrency(quote.totalEstimate - fee);
    const start = addDaysIso(today, c.offset + 2);
    agreements.push({
      id: `RNT-${rntNum--}`,
      vehicleId: rec.id,
      vehicleLabel: inst.displayName,
      vehiclePlate: rec.plateNumber,
      vehicleClass: inst.className,
      vehicleCategory: rec.category,
      customerName: c.name,
      customerPhone: c.phone,
      licenseNumber: c.dl,
      dlVerified: true,
      customerEmail: c.email,
      startDate: start,
      dueDate: addDaysIso(start, c.days),
      plannedDays: c.days,
      dailyRateSnapshot: rec.dailyRate,
      includeInsurance: true,
      quotedBaseCharge: quote.baseCharge,
      quotedAdjustmentAmount: quote.adjustmentAmount,
      quotedAdjustmentLabel: quote.adjustmentLabel,
      quotedInsuranceFee: quote.insuranceFee,
      quotedTotal: quote.totalEstimate,
      securityDepositAmount: getSecurityDeposit(rec.category),
      depositSettlementStatus: 'released',
      depositReleasedAt: addDaysIso(today, c.offset),
      depositRefundRef: `UPI-DEP-${rntNum + 1}`,
      bookingChannel: 'online',
      createdByRole: 'user',
      paymentMode: 'upi',
      registrationSlipNo: `ONL-${rntNum + 1}`,
      startOdometerKm: rec.odometerKm,
      destination: 'Mysuru, Karnataka',
      status: 'cancelled',
      cancelledAt: addDaysIso(today, c.offset),
      cancellationFee: fee,
      refundAmount: refund,
      cancellationReason: c.reason,
    });
  }

  // 26 completed rentals distributed across the trailing 9 months for rich Recharts monthly curves
  const completedSpecs: [number, number, string, string, string, string, number, number, number, string][] = [
    [0, 3, 'veh-spt-07', 'Rohan Malhotra', '+91 98201 34112', 'MH01 20160011234', 3, 0, 410, 'Coorg Resort'],
    [0, 6, 'veh-suv-19', 'Priya Subramanian', '+91 98402 67231', 'TN09 20180054820', 4, 1, 980, 'Ooty'],
    [0, 8, 'veh-bas-16', 'Kabir Sharma', '+91 98114 90231', 'DL04 20190083211', 5, 0, 740, 'Bengaluru City'],
    [0, 9, 'veh-sed-13', 'Ananya Deshmukh', '+91 98450 21408', 'KA01 20180044219', 2, 0, 380, 'Airport VIP Transfer'],
    [0, 10, 'veh-pku-12', 'Harish Bhat', '+91 94480 12904', 'KA19 20150067321', 4, 0, 890, 'Chikkamagaluru Estate'],
    [-1, 5, 'veh-spt-01', 'Rohan Malhotra', '+91 98201 34112', 'MH01 20160011234', 2, 0, 290, 'Bengaluru JW Marriott'],
    [-1, 12, 'veh-suv-18', 'Karthik Reddy', '+91 98861 44590', 'TS09 20160072011', 5, 1, 1340, 'Hampi'],
    [-1, 18, 'veh-sed-09', 'Aishwarya Pai', '+91 98452 77319', 'KA01 20170091204', 4, 0, 780, 'Mysuru'],
    [-1, 24, 'veh-bik-17', 'Tarun Gowda', '+91 99018 55204', 'KA05 20200044118', 3, 0, 520, 'Sakleshpur'],
    [-1, 27, 'veh-bas-05', 'Sneha Iyer', '+91 97400 81326', 'KA03 20190021905', 7, 0, 1120, 'Whitefield Commute'],
    [-2, 4, 'veh-spt-03', 'Priya Subramanian', '+91 98402 67231', 'TN09 20180054820', 3, 0, 440, 'Kabini'],
    [-2, 11, 'veh-suv-12', 'Raghavendra Rao', '+91 98453 49012', 'KA09 20140033821', 6, 0, 1480, 'Udupi Temple Tour'],
    [-2, 19, 'veh-sed-12', 'Rohan Malhotra', '+91 98201 34112', 'MH01 20160011234', 3, 1, 610, 'Bengaluru Tech Summit'],
    [-2, 25, 'veh-ev-03', 'Divya Kulkarni', '+91 96118 29043', 'KA25 20210055091', 5, 0, 860, 'Hubballi'],
    [-3, 6, 'veh-suv-15', 'Kabir Sharma', '+91 98114 90231', 'DL04 20190083211', 4, 0, 920, 'Wayanad'],
    [-3, 14, 'veh-spt-02', 'Nitin Kamath', '+91 98451 60384', 'KA01 20160050192', 3, 0, 460, 'Mysuru Expressway'],
    [-3, 21, 'veh-pku-11', 'Harish Bhat', '+91 94480 12904', 'KA19 20150067321', 5, 1, 1420, 'Kudremukh'],
    [-3, 26, 'veh-bik-01', 'Pooja Deshpande', '+91 96321 74082', 'KA22 20210078340', 6, 0, 310, 'Indiranagar Daily'],
    [-4, 8, 'veh-sed-14', 'Aishwarya Pai', '+91 98452 77319', 'KA01 20170091204', 4, 0, 760, 'Belagavi'],
    [-4, 17, 'veh-suv-17', 'Ananya Deshmukh', '+91 98450 21408', 'KA01 20180044219', 4, 0, 1080, 'Bandipur'],
    [-4, 24, 'veh-bas-11', 'Sneha Iyer', '+91 97400 81326', 'KA03 20190021905', 5, 0, 680, 'Tumakuru'],
    [-5, 7, 'veh-spt-04', 'Nitin Kamath', '+91 98451 60384', 'KA01 20160050192', 2, 0, 320, 'Nandi Hills'],
    [-5, 16, 'veh-suv-20', 'Karthik Reddy', '+91 98861 44590', 'TS09 20160072011', 5, 0, 1390, 'Mangaluru'],
    [-5, 23, 'veh-bik-18', 'Tarun Gowda', '+91 99018 55204', 'KA05 20200044118', 2, 0, 390, 'BR Hills'],
    [-6, 12, 'veh-sed-10', 'Priya Subramanian', '+91 98402 67231', 'TN09 20180054820', 4, 0, 810, 'Mysuru'],
    [-7, 15, 'veh-pku-06', 'Harish Bhat', '+91 94480 12904', 'KA19 20150067321', 4, 0, 960, 'Shivamogga'],
  ];

  for (const [mOff, day, vid, name, phone, dl, days, lateDays, distKm, dest] of completedSpecs) {
    const rec = byId.get(vid)!;
    const inst = hydrateVehicle(rec);
    const returnDate = shiftMonthsClamped(today, mOff, day);
    const dueDate = addDaysIso(returnDate, -lateDays);
    const startDate = addDaysIso(dueDate, -days);
    const quote = inst.calculateRentalQuote(days, true);
    const startOdo = Math.max(200, rec.odometerKm - distKm - Math.abs(mOff) * 400);
    const latePenalty = inst.calculateLatePenalty(lateDays);
    const distFee = inst.calculateDistanceFee(distKm, days + lateDays);
    const totalCharged = roundCurrency(quote.totalEstimate + latePenalty.totalPenalty + distFee.totalFee);
    const earned = Math.floor(totalCharged / 100);

    agreements.push({
      id: `RNT-${rntNum--}`,
      vehicleId: rec.id,
      vehicleLabel: inst.displayName,
      vehiclePlate: rec.plateNumber,
      vehicleClass: inst.className,
      vehicleCategory: rec.category,
      ...(inst.isElectricPlate ? { vehicleIsElectricPlate: true } : {}),
      customerName: name,
      customerPhone: phone,
      licenseNumber: dl,
      dlVerified: true,
      customerEmail: `${name.toLowerCase().replace(/\s+/g, '.')}@example.in`,
      startDate,
      dueDate,
      plannedDays: days,
      dailyRateSnapshot: rec.dailyRate,
      includeInsurance: true,
      quotedBaseCharge: quote.baseCharge,
      quotedAdjustmentAmount: quote.adjustmentAmount,
      quotedAdjustmentLabel: quote.adjustmentLabel,
      quotedInsuranceFee: quote.insuranceFee,
      loyaltyPointsEarned: earned,
      quotedTotal: quote.totalEstimate,
      securityDepositAmount: getSecurityDeposit(rec.category),
      depositSettlementStatus:
        mOff === 0 && lateDays === 0 && agreements.length % 2 === 0
          ? 'held'
          : latePenalty.totalPenalty + distFee.totalFee >= getSecurityDeposit(rec.category)
            ? 'forfeited'
            : latePenalty.totalPenalty + distFee.totalFee > 0
              ? 'partial_release'
              : 'released',
      ...(mOff === 0 && lateDays === 0 && agreements.length % 2 === 0
        ? {}
        : {
            depositReleasedAt: returnDate,
            depositRefundRef: `UPI-DEP-${rntNum + 1}`,
          }),
      bookingChannel: agreements.length % 4 === 0 ? 'offline_onspot' : 'online',
      createdByRole: agreements.length % 4 === 0 ? 'owner' : 'user',
      paymentMode: agreements.length % 4 === 0 ? 'pos_card' : 'upi',
      registrationSlipNo: `${agreements.length % 4 === 0 ? 'OFF' : 'ONL'}-${rntNum + 1}`,
      startOdometerKm: startOdo,
      actualReturnDate: returnDate,
      returnOdometerKm: startOdo + distKm,
      distanceDrivenKm: distKm,
      lateDays,
      latePenaltyTotal: latePenalty.totalPenalty,
      latePenaltyDetail: latePenalty.ruleDescription,
      distanceFeeTotal: distFee.totalFee,
      distanceFeeDetail: distFee.ruleDescription,
      totalCharged,
      destination: dest,
      qrPickupVerifiedAt: `${startDate}T10:00:00`,
      status: 'returned',
    });
  }

  // 4 statewide Karnataka vehicle transportation orders
  const transports: TransportOrder[] = [
    {
      id: 'TRN-401',
      vehicleId: 'veh-suv-19',
      vehicleLabel: '2025 Mahindra XUV700 AX7L AWD',
      vehiclePlate: 'KA 51 XV 3788',
      fromHub: H[1],
      toHub: H[4],
      distanceKm: 162,
      carrierType: 'Flatbed Carrier',
      driverName: 'Ramesh Naik',
      driverPhone: '+91 94491 22018',
      scheduledDate: today,
      etaLabel: '3 hr 40 min',
      costInr: 6350,
      status: 'in_transit',
      currentSpeedKmh: 56,
      notes: 'Weekend Dasara demand rebalance on NH-275.',
    },
    {
      id: 'TRN-402',
      vehicleId: 'veh-spt-07',
      vehicleLabel: '2025 Porsche 911 Carrera S Coupe',
      vehiclePlate: 'KA 05 PC 0911',
      fromHub: H[0],
      toHub: H[13],
      distanceKm: 268,
      carrierType: 'Enclosed Trailer',
      driverName: 'Suresh Poojary',
      driverPhone: '+91 98457 31904',
      scheduledDate: addDaysIso(today, 1),
      etaLabel: '6 hr 5 min',
      costInr: 14750,
      status: 'scheduled',
      currentSpeedKmh: 0,
      notes: 'Private luxury resort booking delivery to Madikeri.',
    },
    {
      id: 'TRN-403',
      vehicleId: 'veh-bas-16',
      vehicleLabel: '2025 Maruti Suzuki Baleno Alpha AGS',
      vehiclePlate: 'KA 05 BL 1648',
      fromHub: H[2],
      toHub: H[6],
      distanceKm: 412,
      carrierType: 'Self-Drive Relocation',
      driverName: 'Manjunath Patil',
      driverPhone: '+91 97415 68023',
      scheduledDate: addDaysIso(today, 0),
      etaLabel: '7 hr 35 min',
      costInr: 6500,
      status: 'in_transit',
      currentSpeedKmh: 61,
      notes: 'NH-48 transfer with FASTag toll sleeve included.',
    },
    {
      id: 'TRN-404',
      vehicleId: 'veh-sed-09',
      vehicleLabel: '2025 Mercedes-Benz E-Class E 220d LWB Silver',
      vehiclePlate: 'KA 01 MC 2355',
      fromHub: H[3],
      toHub: H[5],
      distanceKm: 356,
      carrierType: 'Flatbed Carrier',
      driverName: 'Naveen Acharya',
      driverPhone: '+91 99004 83217',
      scheduledDate: addDaysIso(today, -4),
      etaLabel: 'Delivered',
      costInr: 11750,
      status: 'delivered',
      currentSpeedKmh: 0,
      notes: 'Received & inspected cleanly at Hampankatta Hub.',
    },
  ];

  // 3 smart waiting-list requests attached to rented/maintenance vehicles
  const waitlist: WaitingListEntry[] = [
    {
      id: 'WL-201',
      vehicleId: 'veh-suv-17',
      vehicleLabel: '2025 Mahindra Thar Roxx AX7L 4×4',
      vehiclePlate: 'KA 01 TH 3702',
      customerName: 'Aditi Kulkarni',
      customerPhone: '+91 98459 41203',
      customerEmail: 'aditi.kulkarni@example.in',
      preferredDate: addDaysIso(today, 1),
      createdAt: addDaysIso(today, -2),
      status: 'waiting',
      notes: 'Weekend Sakleshpur trail trip (3 days).',
    },
    {
      id: 'WL-202',
      vehicleId: 'veh-suv-20',
      vehicleLabel: '2025 Mahindra XUV700 AX7L 7S Dazzling Silver',
      vehiclePlate: 'KA 01 XV 3831',
      customerName: 'Sandeep Shetty',
      customerPhone: '+91 97312 88450',
      customerEmail: 'sandeep.shetty@example.in',
      preferredDate: addDaysIso(today, 5),
      createdAt: addDaysIso(today, -1),
      status: 'waiting',
      notes: 'Family airport pickup + Mysuru round trip.',
    },
    {
      id: 'WL-203',
      vehicleId: 'veh-bas-14',
      vehicleLabel: '2025 Maruti Suzuki Swift ZXi+ DualJet',
      vehiclePlate: 'KA 01 SW 1562',
      customerName: 'Revathi Rao',
      customerPhone: '+91 96205 19384',
      customerEmail: 'revathi.rao@example.in',
      preferredDate: addDaysIso(today, 2),
      createdAt: addDaysIso(today, -1),
      status: 'waiting',
      notes: 'City commute — prefers morning slot.',
    },
  ];

  // 7 loyalty accounts (keyed by normalized +91 phone)
  const makeLoyalty = (
    phone: string,
    customerName: string,
    email: string,
    balance: number,
    lifetime: number,
    trips: number,
  ): CustomerLoyaltyAccount => ({
    phone,
    customerName,
    email,
    pointsBalance: balance,
    lifetimePoints: lifetime,
    tier: computeLoyaltyTier(lifetime),
    completedTrips: trips,
    history: [
      {
        id: `ly-${phone.slice(-4)}-1`,
        date: addDaysIso(today, -14),
        type: 'earned',
        points: Math.round(lifetime * 0.45),
        description: 'Earned on completed rental settlement (1 pt / ₹100)',
      },
    ],
  });

  const loyaltyAccounts: CustomerLoyaltyAccount[] = [
    makeLoyalty('+91 98201 34112', 'Rohan Malhotra', 'rohan.malhotra@example.in', 3240, 3840, 6),
    makeLoyalty('+91 98402 67231', 'Priya Subramanian', 'priya.subramanian@example.in', 1860, 2260, 4),
    makeLoyalty('+91 98450 21408', 'Ananya Deshmukh', 'ananya.deshmukh@example.in', 1420, 1820, 4),
    makeLoyalty('+91 98861 44590', 'Karthik Reddy', 'karthik.reddy@example.in', 1180, 1680, 3),
    makeLoyalty('+91 94480 12904', 'Harish Bhat', 'harish.bhat@example.in', 940, 940, 3),
    makeLoyalty('+91 98114 90231', 'Kabir Sharma', 'kabir.sharma@example.in', 680, 680, 2),
    makeLoyalty('+91 96118 29043', 'Divya Kulkarni', 'divya.kulkarni@example.in', 520, 520, 1),
  ];

  // 3 lost-and-found cases
  const lostFound: LostFoundItem[] = [
    {
      id: 'LF-301',
      vehicleId: 'veh-suv-19',
      vehicleLabel: '2025 Mahindra XUV700 AX7L AWD',
      vehiclePlate: 'KA 51 XV 3788',
      agreementId: 'RNT-1078',
      itemTitle: 'Sony WH-1000XM5 Headphones (Black case)',
      description: 'Left in the middle-row armrest pocket after returning from Ooty trip.',
      reporterName: 'Priya Subramanian',
      reporterPhone: '+91 98402 67231',
      hubLocation: H[1],
      reportedDate: addDaysIso(today, -2),
      status: 'found',
      resolutionNote: 'Tagged and stored in Indiranagar locker B-04; ready for customer pickup.',
    },
    {
      id: 'LF-302',
      vehicleId: 'veh-bas-16',
      vehicleLabel: '2025 Maruti Suzuki Baleno Alpha AGS',
      vehiclePlate: 'KA 05 BL 1648',
      agreementId: 'RNT-1077',
      itemTitle: 'Ray-Ban Aviator Sunglasses',
      description: 'Brown polarized frame possibly inside dashboard glovebox.',
      reporterName: 'Kabir Sharma',
      reporterPhone: '+91 98114 90231',
      hubLocation: H[2],
      reportedDate: addDaysIso(today, -1),
      status: 'reported',
    },
    {
      id: 'LF-303',
      vehicleId: 'veh-sed-13',
      vehicleLabel: '2025 BMW 330Li M Sport Pro',
      vehiclePlate: 'KA 01 BM 2527',
      agreementId: 'RNT-1076',
      itemTitle: 'MacBook USB-C 67W Charger',
      description: 'Found inside boot side net during post-trip detailing.',
      reporterName: 'Ananya Deshmukh',
      reporterPhone: '+91 98450 21408',
      hubLocation: H[0],
      reportedDate: addDaysIso(today, -6),
      status: 'returned',
      resolutionNote: 'Handed over in person with ID verification.',
    },
  ];

  // 3 repeated failed payments for the same caller -> triggers 1 High-Risk Fraud Alert live
  const failedAttempts: FailedBookingAttempt[] = [
    {
      id: 'FA-501',
      customerName: 'Varun Khanna',
      customerPhone: '+91 98711 40922',
      customerEmail: 'varun.khanna.tmp@example.in',
      vehicleId: 'veh-spt-01',
      vehicleLabel: '2025 Aston Martin Vantage V8 Coupe',
      reason: 'UPI mandate declined — insufficient limit',
      timestamp: `${today}T08:42:00`,
      amountInr: 103_600,
    },
    {
      id: 'FA-502',
      customerName: 'Varun Khanna',
      customerPhone: '+91 98711 40922',
      customerEmail: 'varun.khanna.tmp@example.in',
      vehicleId: 'veh-spt-01',
      vehicleLabel: '2025 Aston Martin Vantage V8 Coupe',
      reason: 'Card 3DS OTP verification failed',
      timestamp: `${today}T08:36:00`,
      amountInr: 103_600,
    },
    {
      id: 'FA-503',
      customerName: 'Varun Khanna',
      customerPhone: '+91 98711 40922',
      customerEmail: 'varun.khanna.tmp@example.in',
      vehicleId: 'veh-spt-07',
      vehicleLabel: '2025 Porsche 911 Carrera S Coupe',
      reason: 'Card issuer suspected velocity mismatch',
      timestamp: `${today}T08:29:00`,
      amountInr: 85_600,
    },
  ];

  // 3 issued Indian MoRTH smart-card driver licences in the registry
  const issuedLicenses: IssuedDrivingLicense[] = [
    {
      dlNumber: 'MH01 20160011234',
      holderName: 'Rohan Malhotra',
      phone: '+91 98201 34112',
      email: 'rohan.malhotra@example.in',
      dob: '1990-08-12',
      stateCode: 'MH',
      stateName: 'Maharashtra',
      rtoCode: 'MH01',
      address: '14B Worli Sea Face, Mumbai 400018',
      bloodGroup: 'O+',
      vehicleClasses: ['MCWG', 'LMV', 'SPORTS-ELIG'],
      issueDate: '2016-04-18',
      validUntil: '2030-08-12',
      status: 'active',
      issuedBy: 'RTO Mumbai Central (MH01)',
      qrCodeToken: 'DL-MH01-011234',
    },
    {
      dlNumber: 'KA01 20180044219',
      holderName: 'Ananya Deshmukh',
      phone: '+91 98450 21408',
      email: 'ananya.deshmukh@example.in',
      dob: '1994-03-22',
      stateCode: 'KA',
      stateName: 'Karnataka',
      rtoCode: 'KA01',
      address: '42 4th Block, Koramangala, Bengaluru 560034',
      bloodGroup: 'B+',
      vehicleClasses: ['MCWG', 'LMV'],
      issueDate: '2018-06-10',
      validUntil: '2034-03-22',
      status: 'active',
      issuedBy: 'RTO Koramangala, Bengaluru (KA01)',
      qrCodeToken: 'DL-KA01-044219',
    },
    {
      dlNumber: 'KA03 20250048101',
      holderName: 'Harish Bhat',
      phone: '+91 94480 12904',
      email: 'harish.bhat@example.in',
      dob: '1988-11-05',
      stateCode: 'KA',
      stateName: 'Karnataka',
      rtoCode: 'KA03',
      address: '18 100 Feet Road, Indiranagar, Bengaluru 560038',
      bloodGroup: 'A+',
      vehicleClasses: ['MCWG', 'LMV', 'LMV-TR'],
      issueDate: '2025-02-14',
      validUntil: '2035-02-14',
      status: 'active',
      issuedBy: 'RTO Bengaluru East (KA03)',
      qrCodeToken: 'DL-KA03-048101',
    },
  ];

  // 2 realistic seeded penalty records with prepared dual Driver + Rental Owner messages
  const pen1Msgs = buildDualPenaltyMessages({
    penaltyId: 'PEN-601',
    title: 'Overspeeding Violation',
    vehicleLabel: '2025 BMW 330Li M Sport Grey',
    vehiclePlate: 'KA 02 BM 2140',
    agreementId: 'RNT-1089',
    formulaSummary: '₹1,000 base + (8 km/h over × ₹50)',
    totalAmount: 1400,
    securityDepositHeld: 5000,
    depositDeducted: 1400,
    balancePayable: 0,
    driverName: 'Vikramaditya Rao',
    driverPhone: '+91 99001 58320',
    issuedDate: today,
    notes: 'Telemetry spike 108 km/h in 100 km/h Mysuru Expressway zone.',
  });

  const pen2Msgs = buildDualPenaltyMessages({
    penaltyId: 'PEN-602',
    title: 'Overdue Late Return Notice (2 days est.)',
    vehicleLabel: '2025 Mahindra Thar Roxx AX7L 4×4',
    vehiclePlate: 'KA 01 TH 3702',
    agreementId: 'RNT-1090',
    formulaSummary: '2d × ₹7,260 (1.65× ₹4,400) + ₹1,500 rescheduling fee',
    totalAmount: 16020,
    securityDepositHeld: 7500,
    depositDeducted: 7500,
    balancePayable: 8520,
    driverName: 'Ananya Deshmukh',
    driverPhone: '+91 98450 21408',
    issuedDate: today,
    notes: 'Automated overdue notice dispatched ahead of vehicle return.',
  });

  const penaltyRecords: PenaltyRecord[] = [
    {
      id: 'PEN-601',
      vehicleId: 'veh-sed-04',
      vehicleLabel: '2025 BMW 330Li M Sport Grey',
      vehiclePlate: 'KA 02 BM 2140',
      vehicleCategory: 'sedan',
      agreementId: 'RNT-1089',
      category: 'overspeed',
      title: 'Overspeeding Violation',
      formulaSummary: '₹1,000 base + (8 km/h over × ₹50)',
      baseAmount: 400,
      extraFee: 1000,
      extraFeeLabel: 'MV Act telemetry base penalty',
      gstAmount: 0,
      totalAmount: 1400,
      securityDepositHeld: 5000,
      depositDeducted: 1400,
      balancePayable: 0,
      driverName: 'Vikramaditya Rao',
      driverPhone: '+91 99001 58320',
      driverEmail: 'vikram.rao@example.in',
      ownerName: FLEET_OWNER_PROFILE.name,
      ownerPhone: FLEET_OWNER_PROFILE.phone,
      issuedAt: `${today} 09:40`,
      issuedDate: today,
      status: 'deducted',
      driverMessage: pen1Msgs.driverMessage,
      ownerMessage: pen1Msgs.ownerMessage,
      notes: 'Telemetry spike 108 km/h in 100 km/h Mysuru Expressway zone.',
    },
    {
      id: 'PEN-602',
      vehicleId: 'veh-suv-17',
      vehicleLabel: '2025 Mahindra Thar Roxx AX7L 4×4',
      vehiclePlate: 'KA 01 TH 3702',
      vehicleCategory: 'suv',
      agreementId: 'RNT-1090',
      category: 'late_return',
      title: 'Overdue Late Return Notice (2 days est.)',
      formulaSummary: '2d × ₹7,260 (1.65× ₹4,400) + ₹1,500 rescheduling fee',
      baseAmount: 14520,
      extraFee: 1500,
      extraFeeLabel: 'Rescheduling fee',
      gstAmount: 0,
      totalAmount: 16020,
      securityDepositHeld: 7500,
      depositDeducted: 7500,
      balancePayable: 8520,
      driverName: 'Ananya Deshmukh',
      driverPhone: '+91 98450 21408',
      driverEmail: 'ananya.deshmukh@example.in',
      ownerName: FLEET_OWNER_PROFILE.name,
      ownerPhone: FLEET_OWNER_PROFILE.phone,
      issuedAt: `${today} 08:15`,
      issuedDate: today,
      status: 'unpaid',
      driverMessage: pen2Msgs.driverMessage,
      ownerMessage: pen2Msgs.ownerMessage,
      notes: 'Automated overdue notice dispatched ahead of vehicle return.',
    },
  ];

  // 1 seeded standardized vehicle-issue refund claim
  const issueRefunds: IssueRefundClaim[] = [
    {
      id: 'REF-701',
      agreementId: 'RNT-1077',
      vehicleId: 'veh-bas-16',
      vehicleLabel: '2025 Maruti Suzuki Baleno Alpha AGS',
      vehiclePlate: 'KA 05 BL 1648',
      customerName: 'Kabir Sharma',
      customerPhone: '+91 98114 90231',
      issueType: 'ac_cooling_failure',
      issueLabel: 'AC / Cabin Cooling Failure',
      severity: 'major',
      reportedDate: addDaysIso(today, -3),
      affectedDays: 2,
      unusedDaysRefund: 0,
      rebateAmount: 1030,
      inconvenienceCredit: 0,
      depositRefundAmount: 0,
      totalRefundableInr: 1030,
      formulaSummary: '25% × (2d × ₹2,060)',
      explanation: '25% comfort rebate applied across 2 affected days for cabin AC fault.',
      movedToMaintenance: false,
      goodwillPointsAwarded: 120,
      status: 'refunded',
      notes: 'AC condenser gas recharged at Whitefield workshop; UPI refund credited.',
    },
  ];

  return {
    version: 4,
    photoRevision: CURRENT_PHOTO_REVISION,
    vehicles,
    agreements,
    transports,
    waitlist,
    loyaltyAccounts,
    lostFound,
    reminderLogs: {},
    failedAttempts,
    fraudDecisions: {},
    penaltyRecords,
    issuedLicenses,
    issueRefunds,
  };
}
