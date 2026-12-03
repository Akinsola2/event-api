import { sql } from "@/db";
import { getEventBookings } from "@/db/queries";

export async function GET(
  _request: Request,
  context: RouteContext<"/events/[id]/bookings">,
) {
  const { id } = await context.params;
  if (!/^[1-9]\d*$/.test(id)) {
    return Response.json({ error: "Invalid event id." }, { status: 400 });
  }

  const eventId = Number(id);
  if (!Number.isSafeInteger(eventId) || eventId < 1) {
    return Response.json({ error: "Invalid event id." }, { status: 400 });
  }

  const [event] = await sql<{ id: number }[]>`
    SELECT id FROM events WHERE id = ${eventId}
  `;
  if (!event) {
    return Response.json({ error: "Event not found." }, { status: 404 });
  }

  return Response.json(await getEventBookings(eventId));
}
