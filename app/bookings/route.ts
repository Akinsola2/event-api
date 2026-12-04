import { sql } from "@/db";

type BookingRequest = {
  eventId: number;
  memberId: number;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function readBookingRequest(value: unknown): BookingRequest | null {
  if (!isRecord(value)) {
    return null;
  }

  const { eventId, memberId } = value;
  if (
    typeof eventId !== "number" ||
    !Number.isSafeInteger(eventId) ||
    eventId < 1 ||
    typeof memberId !== "number" ||
    !Number.isSafeInteger(memberId) ||
    memberId < 1
  ) {
    return null;
  }

  return { eventId, memberId };
}

function readBookingId(value: unknown): number | null {
  if (!isRecord(value)) {
    return null;
  }

  const { bookingId } = value;
  if (
    typeof bookingId !== "number" ||
    !Number.isSafeInteger(bookingId) ||
    bookingId < 1
  ) {
    return null;
  }

  return bookingId;
}

export async function POST(request: Request) {
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return Response.json(
      { error: "Request body must be valid JSON." },
      { status: 400 },
    );
  }

  const bookingRequest = readBookingRequest(payload);
  if (!bookingRequest) {
    return Response.json(
      { error: "A valid eventId and memberId are required." },
      { status: 400 },
    );
  }

  const result = await sql.begin(async (transaction) => {
    const [event] = await transaction<{ id: number; capacity: number }[]>`
      SELECT id, capacity
      FROM events
      WHERE id = ${bookingRequest.eventId}
      FOR UPDATE
    `;
    if (!event) {
      return { kind: "event-not-found" as const };
    }

    const [member] = await transaction<{ id: number }[]>`
      SELECT id
      FROM members
      WHERE id = ${bookingRequest.memberId}
      FOR KEY SHARE
    `;
    if (!member) {
      return { kind: "member-not-found" as const };
    }

    const [bookingCount] = await transaction<{ count: number }[]>`
      SELECT COUNT(*)::integer AS count
      FROM bookings
      WHERE event_id = ${bookingRequest.eventId}
    `;
    if (bookingCount.count >= event.capacity) {
      return { kind: "event-full" as const };
    }

    const [existingBooking] = await transaction<{ id: number }[]>`
      SELECT id
      FROM bookings
      WHERE event_id = ${bookingRequest.eventId}
        AND member_id = ${bookingRequest.memberId}
    `;
    if (existingBooking) {
      return { kind: "already-booked" as const };
    }

    const [booking] = await transaction<{
      id: number;
      event_id: number;
      member_id: number;
      booked_at: Date;
    }[]>`
      INSERT INTO bookings (event_id, member_id)
      VALUES (${bookingRequest.eventId}, ${bookingRequest.memberId})
      RETURNING id, event_id, member_id, booked_at
    `;

    return { kind: "created" as const, booking };
  });

  if (result.kind === "event-not-found") {
    return Response.json({ error: "Event not found." }, { status: 404 });
  }
  if (result.kind === "member-not-found") {
    return Response.json({ error: "Member not found." }, { status: 404 });
  }
  if (result.kind === "already-booked") {
    return Response.json(
      { error: "This member already has a booking for the event." },
      { status: 409 },
    );
  }
  if (result.kind === "event-full") {
    return Response.json({ error: "Event is full" }, { status: 400 });
  }

  return Response.json(result.booking, { status: 201 });
}

export async function DELETE(request: Request) {
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return Response.json(
      { error: "Request body must be valid JSON." },
      { status: 400 },
    );
  }

  const bookingId = readBookingId(payload);
  if (bookingId === null) {
    return Response.json(
      { error: "A valid bookingId is required." },
      { status: 400 },
    );
  }

  const [booking] = await sql<{ id: number }[]>`
    DELETE FROM bookings
    WHERE id = ${bookingId}
    RETURNING id
  `;

  if (!booking) {
    return Response.json({ error: "Booking not found." }, { status: 404 });
  }

  return Response.json(booking);
}
