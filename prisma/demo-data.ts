// Demo data shared by `npm run db:seed` (local/staging) and `npm run db:seed-demo` (client walkthrough,
// also on the server). Remove it with `npm run db:wipe-demo`. Never creates or changes users.
// All people are fictional. Phone numbers use Ofcom's 07700 900xxx range reserved for drama/fiction.
// Bookings go through the real HolidayTaxis mapper and bookings repo, so they look like synced data.
// Dates are relative to the moment the script runs (today, tomorrow, in three days).
import { mapBookingResponse } from "@/connectors/holidaytaxis/mapper";
import { PARTNER_CODE } from "@/connectors/holidaytaxis/sync";
import { db } from "@/lib/db";
import { addDays, dateInZone, wallClock } from "@/lib/time";
import { ensurePartner, saveBooking } from "@/modules/bookings/repo";
import type { NormalizedNote } from "@/modules/bookings/types";
import { DEMO_REF_PREFIX, DEMO_VEHICLE_REGISTRATIONS } from "@/modules/demo/guard";

const now = new Date();
const today = dateInZone(now, "Europe/London");
const tomorrow = addDays(today, 1);
const inThreeDays = addDays(today, 3);
const at = (day: string, hhmm: string) => `${day}T${hhmm}:00`;
/** Local UK wall-clock time `minutes` from now (negative = in the past), "YYYY-MM-DDTHH:MM:00". */
const fromNow = (minutes: number) => `${wallClock(new Date(now.getTime() + minutes * 60_000), "Europe/London").toISOString().slice(0, 16)}:00`;
const utc = (minutesAgo: number) => new Date(now.getTime() - minutesAgo * 60_000).toISOString().slice(0, 19);

// ───────────────────────── Drivers and vehicles ─────────────────────────

const drivers = [
  { id: "demo-driver-1", name: "Daniel Okafor", phoneE164: "+447700900101", preferredContact: "WHATSAPP", contactMethods: ["WHATSAPP", "VOICE", "SMS"], licenseNumber: "OKAFO801015D99AB" },
  { id: "demo-driver-2", name: "Priya Shah", phoneE164: "+447700900102", preferredContact: "VOICE", contactMethods: ["VOICE", "SMS"], licenseNumber: "SHAHP852304P99CD" },
  { id: "demo-driver-3", name: "Tomasz Nowak", phoneE164: "+447700900103", preferredContact: "SMS", contactMethods: ["SMS", "VOICE"], licenseNumber: null },
  { id: "demo-driver-4", name: "Grace Mensah", phoneE164: "+447700900104", preferredContact: "VIBER", contactMethods: ["VIBER", "WHATSAPP", "VOICE"], licenseNumber: "MENSA906127G99EF" },
] as const;

const vehicles = [
  { registration: DEMO_VEHICLE_REGISTRATIONS[0], make: "Mercedes-Benz", model: "E-Class", colour: "Black", seats: 3, description: "Executive saloon" },
  { registration: DEMO_VEHICLE_REGISTRATIONS[1], make: "Mercedes-Benz", model: "V-Class", colour: "Black", seats: 7, description: "Executive MPV" },
  { registration: DEMO_VEHICLE_REGISTRATIONS[2], make: "Toyota", model: "Prius+", colour: "Silver", seats: 4, description: "Standard car" },
  { registration: DEMO_VEHICLE_REGISTRATIONS[3], make: "Ford", model: "Transit Custom", colour: "White", seats: 8, description: "Minibus" },
] as const;

// ───────────────────────── HolidayTaxis-shaped payloads ─────────────────────────

type Gw = { type: string; name: string; code: string };
const LHR: Gw = { type: "Airport", name: "London Heathrow Airport", code: "LHR" };
const LGW: Gw = { type: "Airport", name: "London Gatwick Airport", code: "LGW" };
const STN: Gw = { type: "Airport", name: "London Stansted Airport", code: "STN" };
const LCY: Gw = { type: "Airport", name: "London City Airport", code: "LCY" };
const STP: Gw = { type: "Train Station", name: "London St Pancras International", code: "STP" };
const CENTRAL: Gw = { type: "Resort", name: "London city centre", code: "1001" };
const origin = (name: string, code: string) => ({ type: "Airport", name, code });

const hotel = (name: string, address1: string, postcode: string) => ({
  name,
  address1,
  address2: "London",
  address3: postcode,
  telephone: "+44 20 7946 0000",
});
const transport = (flightnumber: string | null = null, trainnumber: string | null = null) => ({
  flightnumber,
  shipname: null,
  cruiseline: null,
  trainnumber,
  busnumber: null,
});
const CHILD_SEAT = [{ extra: "Child Seat (9 - 18kg, 20 - 40lb, 9mths - 4yr)", quantity: 1 }];

function arrivalBlock(time: string, gw: Gw, flight: string | null, from: Gw | null, accom: ReturnType<typeof hotel>, extras: unknown = null, train: string | null = null) {
  return {
    pickup: { arrivaldate: time, gateway: gw, accommodation: null, newpickupaddress: null, ...transport(flight, train), flightorigingateway: from },
    dropoff: { gateway: CENTRAL, accommodation: accom, ...transport(), flightdestinationgateway: null },
    optionalextras: extras,
  };
}

function departureBlock(pickup: string, flightTime: string, gw: Gw, flight: string, to: Gw, accom: ReturnType<typeof hotel>, extras: unknown = null) {
  return {
    pickup: { pickupdate: pickup, gateway: CENTRAL, accommodation: accom, newpickupaddress: null, ...transport(), flightorigingateway: null },
    dropoff: { departuredate: flightTime, gateway: gw, accommodation: null, ...transport(flight), flightdestinationgateway: to },
    optionalextras: extras,
  };
}

interface Demo {
  ref: string;
  bookingreference: string;
  status: "PCON" | "ACON" | "PAMM" | "AAMM" | "PCAN" | "ACAN";
  bookingtype: "Arrival" | "Departure" | "Return transfer" | "Tailormade";
  lead: [title: string, first: string, last: string, phoneSuffix: string];
  vehicle: [name: string, unittype: "vehicle" | "passenger", unitcount: number];
  pax: [adults: number, children: number, infants: number];
  costs: [transfer: number, extras: number, credits: number];
  arrival?: unknown;
  departure?: unknown;
  tailormade?: unknown;
  openQuery?: boolean;
  bookedMinutesAgo: number;
  modifiedMinutesAgo?: number;
  cancelledMinutesAgo?: number;
  notes?: string[];
  /** Journeys to leave without a driver ("arrival", "departure", "tailormade") */
  noDriver?: string[];
  /** Pending booking that already had a driver sent to HolidayTaxis (e.g. cancelled after allocation) */
  driverSent?: boolean;
}

function payload(d: Demo) {
  const [title, first, last, phone] = d.lead;
  return {
    booking: {
      general: {
        ref: d.ref,
        bookingreference: d.bookingreference,
        orderref: d.ref.endsWith("2") ? null : `AGT-${d.ref.slice(-4)}`,
        status: d.status,
        bookingtype: d.bookingtype,
        leadpassenger: { name: `${title} ${first} ${last}`, title, firstname: first, lastname: last, telephone: `+447700900${phone}` },
        vehicle: { name: d.vehicle[0], unittype: d.vehicle[1], unitcount: d.vehicle[2] },
        passengers: { adults: d.pax[0], children: d.pax[1], infants: d.pax[2] },
        language: "en",
        datebooked: utc(d.bookedMinutesAgo),
        datelastmodified: d.modifiedMinutesAgo ? utc(d.modifiedMinutesAgo) : null,
        datecancelled: d.cancelledMinutesAgo ? utc(d.cancelledMinutesAgo) : null,
      },
      costs: { currencycode: "GBP", decimalplaces: 2, transfer: d.costs[0], optionalextras: d.costs[1], credits: d.costs[2] },
      ...(d.arrival ? { arrival: d.arrival } : {}),
      ...(d.departure ? { departure: d.departure } : {}),
      ...(d.tailormade ? { tailormade: d.tailormade } : {}),
      notes: `https://suppliers.holidaytaxis.com/bookings/notes/${d.ref}`,
      hasopenquery: d.openQuery ? "Y" : "",
    },
    warnings: [],
  };
}

const RITZ = hotel("Demo Grand Hotel Mayfair", "12 Example Street", "W1J 9AA");
const KENS = hotel("Demo Kensington Gardens Hotel", "48 Sample Road", "W8 4PT");
const SOUTHBANK = hotel("Demo Riverside Apartments", "7 Placeholder Walk", "SE1 9PX");

const demos: Demo[] = [
  {
    ref: "DEMO-100001", bookingreference: "DM1A01", status: "PCON", bookingtype: "Arrival",
    lead: ["Mr", "Alex", "Rivera", "201"], vehicle: ["Private Standard Car 1 - 3", "vehicle", 1], pax: [2, 1, 0], costs: [6500, 1000, 0],
    arrival: arrivalBlock(at(today, "14:35"), LHR, "BA2490", origin("Madrid Barajas Airport", "MAD"), RITZ, CHILD_SEAT),
    bookedMinutesAgo: 90,
  },
  {
    ref: "DEMO-100002", bookingreference: "DM1A02", status: "PAMM", bookingtype: "Departure",
    lead: ["Ms", "Jordan", "Blake", "202"], vehicle: ["Private Executive Car 1 - 3", "vehicle", 1], pax: [2, 0, 0], costs: [8900, 0, 0],
    departure: departureBlock(at(tomorrow, "05:45"), at(tomorrow, "09:10"), LGW, "EZY8011", origin("Geneva Airport", "GVA"), KENS),
    bookedMinutesAgo: 60 * 24 * 9, modifiedMinutesAgo: 45,
  },
  {
    ref: "DEMO-100003", bookingreference: "DM1A03", status: "PCAN", bookingtype: "Arrival",
    lead: ["Mrs", "Morgan", "Lee", "203"], vehicle: ["Shared Standard Shuttle", "passenger", 2], pax: [2, 0, 0], costs: [3200, 0, 0],
    arrival: arrivalBlock(at(today, "18:20"), STN, "FR1234", origin("Dublin Airport", "DUB"), SOUTHBANK),
    bookedMinutesAgo: 60 * 24 * 20, modifiedMinutesAgo: 30, cancelledMinutesAgo: 30,
    driverSent: true,
  },
  {
    ref: "DEMO-100004", bookingreference: "DM1A04", status: "ACON", bookingtype: "Return transfer",
    lead: ["Mr", "Casey", "Novak", "204"], vehicle: ["Private Minibus 1 - 8", "vehicle", 1], pax: [4, 2, 1], costs: [21000, 2000, -1500],
    arrival: arrivalBlock(at(today, "09:50"), LHR, "AA100", origin("New York JFK Airport", "JFK"), KENS, [...CHILD_SEAT, { extra: "Infant Seat (0 - 13kg)", quantity: 1 }]),
    departure: departureBlock(at(tomorrow, "16:15"), at(tomorrow, "19:40"), LHR, "AA101", origin("New York JFK Airport", "JFK"), KENS, CHILD_SEAT),
    bookedMinutesAgo: 60 * 24 * 30, notes: ["Confirmed Booking"],
  },
  {
    ref: "DEMO-100005", bookingreference: "DM1A05", status: "AAMM", bookingtype: "Departure",
    lead: ["Dr", "Robin", "Achebe", "205"], vehicle: ["Private Standard Car 1 - 3", "vehicle", 1], pax: [1, 0, 0], costs: [5800, 0, 0],
    departure: departureBlock(at(today, "16:30"), at(today, "19:55"), LCY, "BA8457", origin("Amsterdam Schiphol Airport", "AMS"), RITZ),
    openQuery: true, bookedMinutesAgo: 60 * 24 * 5, modifiedMinutesAgo: 60 * 6,
    notes: ["Confirmed Booking", "Flight Number Query: flight number BA8457 not found for this date, please confirm"],
  },
  {
    ref: "DEMO-100006", bookingreference: "TM-900006", status: "ACON", bookingtype: "Tailormade",
    lead: ["Ms", "Taylor", "Fernandes", "206"], vehicle: ["Private Transfer", "vehicle", 1], pax: [3, 0, 0], costs: [15000, 0, 0],
    tailormade: {
      countrycode: "GB",
      additionalinfo: "Wedding party, please arrive 10 minutes early",
      pickup: { transferdate: at(tomorrow, "11:00"), gateway: null, address: { line1: "5 Demo Mews", line2: "", city: "London", postcode: "NW1 6XE" } },
      dropoff: { gateway: null, address: { line1: "The Example Manor", line2: "Hampton Lane", city: "Windsor", postcode: "SL4 1AA" } },
    },
    bookedMinutesAgo: 60 * 24 * 14, notes: ["Confirmed Booking"], noDriver: ["tailormade"],
  },
  {
    ref: "DEMO-100007", bookingreference: "DM1A07", status: "ACAN", bookingtype: "Arrival",
    lead: ["Mr", "Sam", "Okoro", "207"], vehicle: ["Private Standard Car 1 - 3", "vehicle", 1], pax: [1, 0, 0], costs: [5500, 0, 0],
    arrival: arrivalBlock(at(today, "12:05"), LGW, "VS402", origin("Johannesburg Airport", "JNB"), SOUTHBANK),
    bookedMinutesAgo: 60 * 24 * 12, modifiedMinutesAgo: 60 * 26, cancelledMinutesAgo: 60 * 26, notes: ["Cancellation Confirmed"],
  },
  {
    ref: "DEMO-100008", bookingreference: "DM1A08", status: "ACON", bookingtype: "Arrival",
    lead: ["Mrs", "Avery", "Lindqvist", "208"], vehicle: ["Private Executive Car 1 - 3", "vehicle", 1], pax: [2, 0, 0], costs: [7400, 0, 0],
    arrival: arrivalBlock(at(today, "20:45"), LCY, "LX454", origin("Zurich Airport", "ZRH"), RITZ),
    bookedMinutesAgo: 60 * 24 * 3, notes: ["Confirmed Booking"], noDriver: ["arrival"],
  },
  {
    ref: "DEMO-100009", bookingreference: "DM1A09", status: "ACON", bookingtype: "Departure",
    lead: ["Mr", "Quinn", "Haddad", "209"], vehicle: ["Private Standard Car 1 - 3", "vehicle", 1], pax: [2, 1, 0], costs: [6100, 1000, 0],
    departure: departureBlock(at(today, "11:20"), at(today, "14:50"), LHR, "EK2", origin("Dubai International Airport", "DXB"), SOUTHBANK, CHILD_SEAT),
    bookedMinutesAgo: 60 * 24 * 7, notes: ["Confirmed Booking"],
  },
  {
    ref: "DEMO-100010", bookingreference: "DM1A10", status: "ACON", bookingtype: "Arrival",
    lead: ["Ms", "Riley", "Moreau", "210"], vehicle: ["Private Standard Car 1 - 3", "vehicle", 1], pax: [2, 0, 0], costs: [4800, 0, 0],
    arrival: arrivalBlock(at(tomorrow, "13:30"), STP, null, null, KENS, null, "ES9024"),
    bookedMinutesAgo: 60 * 24 * 2, notes: ["Confirmed Booking"],
  },
  {
    ref: "DEMO-100011", bookingreference: "DM1A11", status: "PCON", bookingtype: "Departure",
    lead: ["Ms", "Harper", "Quist", "211"], vehicle: ["Private Standard Car 1 - 3", "vehicle", 1], pax: [3, 0, 0], costs: [6200, 0, 0],
    departure: departureBlock(at(inThreeDays, "08:00"), at(inThreeDays, "11:25"), LHR, "BA306", origin("Paris Charles de Gaulle Airport", "CDG"), RITZ),
    bookedMinutesAgo: 20,
  },
  {
    // Pending, pickup two hours ago: shows "Pickup passed", outside the 24-hour count.
    ref: "DEMO-100012", bookingreference: "DM1A12", status: "PCON", bookingtype: "Arrival",
    lead: ["Mr", "Jamie", "Osei", "212"], vehicle: ["Private Standard Car 1 - 3", "vehicle", 1], pax: [1, 0, 0], costs: [5200, 0, 0],
    arrival: arrivalBlock(fromNow(-120), LGW, "BA2641", origin("Rome Fiumicino Airport", "FCO"), SOUTHBANK),
    bookedMinutesAgo: 60 * 5,
  },
];

/** The PAMM booking's previous accepted version, so the Amended view has a diff to show. */
const previousOf: Record<string, (d: Demo) => Demo> = {
  "DEMO-100002": (d) => ({
    ...d,
    status: "ACON",
    pax: [1, 0, 0],
    departure: departureBlock(at(tomorrow, "06:15"), at(tomorrow, "09:40"), LGW, "EZY8013", origin("Geneva Airport", "GVA"), KENS),
    modifiedMinutesAgo: undefined,
  }),
};

// ───────────────────────── Seed ─────────────────────────

/** Loads (or reloads) the demo drivers, vehicles and DEMO- bookings. Returns a one-line summary. */
export async function seedDemo(): Promise<string> {
  const partner = await ensurePartner(PARTNER_CODE, "HolidayTaxis");

  for (const d of drivers) {
    const data = { ...d, contactMethods: [...d.contactMethods], active: true };
    await db.driver.upsert({ where: { id: d.id }, create: data, update: data });
  }
  const vehicleRows = [];
  for (const v of vehicles) {
    const data = { ...v, active: true };
    vehicleRows.push(await db.vehicle.upsert({ where: { registration: v.registration }, create: data, update: data }));
  }

  // Recreate demo bookings from scratch so repeated runs do not pile up versions and events.
  // Only DEMO- refs are touched; deletes cascade to journeys, versions, events, notes and allocations.
  await db.booking.deleteMany({ where: { partnerId: partner.id, partnerRef: { startsWith: DEMO_REF_PREFIX } } });

  const counts: Record<string, number> = {};
  let driverIndex = 0;

  for (const d of demos) {
    const notes: NormalizedNote[] = (d.notes ?? []).map((text, i) => ({
      noteDateUtc: new Date(now.getTime() - (60 - i) * 60_000),
      author: text.includes("Query") ? "Supplier: Supplier Connect API" : "HolidayTaxis",
      text,
    }));

    const previous = previousOf[d.ref];
    if (previous) {
      const { booking } = mapBookingResponse(payload(previous(d)));
      await saveBooking(partner.id, booking, { lastActionUtc: new Date(now.getTime() - 60 * 24 * 60_000), notes: [] });
    }

    const { booking } = mapBookingResponse(payload(d));
    const lastAction = new Date(now.getTime() - (d.modifiedMinutesAgo ?? d.bookedMinutesAgo) * 60_000);
    await saveBooking(partner.id, booking, { lastActionUtc: lastAction, notes });
    counts[d.status] = (counts[d.status] ?? 0) + 1;

    // Allocations for accepted jobs, except the ones deliberately left without a driver.
    const row = await db.booking.findUniqueOrThrow({
      where: { partnerId_partnerRef: { partnerId: partner.id, partnerRef: d.ref } },
      include: { journeys: true },
    });
    if (d.status === "ACON" || d.status === "AAMM" || d.driverSent) {
      for (const j of row.journeys) {
        if (d.noDriver?.includes(j.kind)) continue;
        const i = driverIndex++ % drivers.length;
        await db.allocation.create({
          data: {
            bookingId: row.id,
            journeyId: j.id,
            vehicleIdentifier: `${j.kind.slice(0, 3)}-1`,
            driverId: drivers[i].id,
            vehicleId: vehicleRows[i].id,
            ...(d.driverSent ? { sentAt: new Date(now.getTime() - 60 * 24 * 60_000), httpStatus: 200 } : {}),
          },
        });
      }
    }
  }

  const bookings = await db.booking.count({ where: { partnerRef: { startsWith: DEMO_REF_PREFIX } } });
  const journeys = await db.journey.count({ where: { booking: { partnerRef: { startsWith: DEMO_REF_PREFIX } } } });
  const allocations = await db.allocation.count({ where: { booking: { partnerRef: { startsWith: DEMO_REF_PREFIX } } } });
  return (
    `Seeded partner ${PARTNER_CODE}, ${drivers.length} drivers, ${vehicles.length} vehicles, ` +
      `${bookings} demo bookings (${journeys} journeys, ${allocations} with a driver) for ${today} and ${tomorrow}. ` +
      `Statuses: ${Object.entries(counts).map(([s, n]) => `${s}=${n}`).join(", ")}`
  );
}

