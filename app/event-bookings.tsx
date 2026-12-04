"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { LibraryEvent, LibraryMember } from "@/db/queries";

type BookingMessage = {
  eventId: number;
  status: "success" | "error";
  text: string;
};

type EventAttendee = {
  id: number;
  memberName: string;
  bookedAt: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function readEventAttendees(value: unknown): EventAttendee[] | null {
  if (!Array.isArray(value)) {
    return null;
  }

  const attendees: EventAttendee[] = [];
  for (const booking of value) {
    if (
      !isRecord(booking) ||
      typeof booking.id !== "number" ||
      !Number.isSafeInteger(booking.id) ||
      typeof booking.member_name !== "string" ||
      typeof booking.booked_at !== "string" ||
      Number.isNaN(Date.parse(booking.booked_at))
    ) {
      return null;
    }

    attendees.push({
      id: booking.id,
      memberName: booking.member_name,
      bookedAt: booking.booked_at,
    });
  }

  return attendees;
}

function readApiError(value: unknown, fallback: string) {
  if (isRecord(value) && typeof value.error === "string") {
    return value.error;
  }
  return fallback;
}

function eventDate(date: Date | string) {
  return new Intl.DateTimeFormat("en", {
    dateStyle: "full",
    timeStyle: "short",
  }).format(date instanceof Date ? date : new Date(date));
}

export default function EventBookings({
  events,
  members,
}: {
  events: LibraryEvent[];
  members: LibraryMember[];
}) {
  const router = useRouter();
  const [selectedMemberId, setSelectedMemberId] = useState("");
  const [pendingEventId, setPendingEventId] = useState<number | null>(null);
  const [message, setMessage] = useState<BookingMessage | null>(null);
  const [selectedEventId, setSelectedEventId] = useState<number | null>(null);
  const [attendees, setAttendees] = useState<EventAttendee[] | null>(null);
  const [isLoadingAttendees, setIsLoadingAttendees] = useState(false);
  const [attendeeError, setAttendeeError] = useState<string | null>(null);
  const [attendeeNotice, setAttendeeNotice] = useState<string | null>(null);
  const [pendingCancellationId, setPendingCancellationId] = useState<
    number | null
  >(null);

  const selectedEvent = events.find((event) => event.id === selectedEventId);

  useEffect(() => {
    if (message?.status !== "success") {
      return;
    }

    const timeoutId = window.setTimeout(() => setMessage(null), 3000);
    return () => window.clearTimeout(timeoutId);
  }, [message]);

  useEffect(() => {
    if (selectedEventId === null) {
      return;
    }

    const controller = new AbortController();
    void (async () => {
      try {
        const response = await fetch(
          `/events/${selectedEventId}/bookings`,
          { signal: controller.signal },
        );
        const result: unknown = await response.json();

        if (!response.ok) {
          setAttendeeError(
            readApiError(result, "Unable to load event bookings."),
          );
          return;
        }

        const loadedAttendees = readEventAttendees(result);
        if (!loadedAttendees) {
          setAttendeeError("The booking service returned an invalid response.");
          return;
        }

        setAttendees(loadedAttendees);
      } catch {
        if (!controller.signal.aborted) {
          setAttendeeError("Unable to load event bookings. Please try again.");
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsLoadingAttendees(false);
        }
      }
    })();

    return () => controller.abort();
  }, [selectedEventId]);

  useEffect(() => {
    if (selectedEventId === null) {
      return;
    }

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        window.history.back();
      }
    }

    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [selectedEventId]);

  useEffect(() => {
    function syncEventDetailsToUrl() {
      const match = window.location.pathname.match(
        /^\/events\/([1-9]\d*)\/bookings$/,
      );
      const eventId = match ? Number(match[1]) : null;
      const validEventId =
        eventId !== null && Number.isSafeInteger(eventId) ? eventId : null;

      setSelectedEventId(validEventId);
      setAttendees(null);
      setAttendeeError(null);
      setAttendeeNotice(null);
      setIsLoadingAttendees(validEventId !== null);
    }

    window.addEventListener("popstate", syncEventDetailsToUrl);
    return () => window.removeEventListener("popstate", syncEventDetailsToUrl);
  }, []);

  function openEventDetails(eventId: number) {
    setAttendees(null);
    setAttendeeError(null);
    setAttendeeNotice(null);
    setIsLoadingAttendees(true);
    window.history.pushState(null, "", `/events/${eventId}/bookings`);
    setSelectedEventId(eventId);
  }

  function closeEventDetails() {
    if (
      selectedEventId !== null &&
      window.location.pathname === `/events/${selectedEventId}/bookings`
    ) {
      window.history.back();
    } else {
      setSelectedEventId(null);
    }
    setAttendees(null);
    setAttendeeError(null);
    setAttendeeNotice(null);
    setIsLoadingAttendees(false);
  }

  async function bookEvent(eventId: number) {
    setPendingEventId(eventId);
    setMessage(null);

    try {
      const response = await fetch("/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eventId,
          memberId: Number(selectedMemberId),
        }),
      });
      const result: unknown = await response.json();

      if (!response.ok) {
        setMessage({
          eventId,
          status: "error",
          text: readApiError(result, "Unable to complete this booking."),
        });
        return;
      }

      setMessage({
        eventId,
        status: "success",
        text: "Your place has been reserved.",
      });
      router.refresh();
    } catch {
      setMessage({
        eventId,
        status: "error",
        text: "Unable to reach the booking service. Please try again.",
      });
    } finally {
      setPendingEventId(null);
    }
  }

  async function cancelBooking(attendee: EventAttendee) {
    if (!selectedEvent) {
      return;
    }

    if (
      !window.confirm(
        `Cancel ${attendee.memberName}'s booking for ${selectedEvent.title}?`,
      )
    ) {
      return;
    }

    setPendingCancellationId(attendee.id);
    setAttendeeError(null);
    setAttendeeNotice(null);

    try {
      const response = await fetch("/bookings", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bookingId: attendee.id }),
      });
      const result: unknown = await response.json();

      if (!response.ok) {
        setAttendeeError(
          readApiError(result, "Unable to cancel this booking."),
        );
        return;
      }

      setAttendees((current) =>
        current?.filter((booking) => booking.id !== attendee.id) ?? null,
      );
      setAttendeeNotice(`Booking for ${attendee.memberName} has been canceled.`);
      router.refresh();
    } catch {
      setAttendeeError("Unable to reach the booking service. Please try again.");
    } finally {
      setPendingCancellationId(null);
    }
  }

  const totalBookings = events.reduce(
    (total, event) => total + event.booking_count,
    0,
  );

  return (
    <section
      aria-labelledby="events-title"
      className="catalog event-bookings"
      id="events"
    >
      <div className="catalog-heading">
        <div>
          <p className="eyebrow">UPCOMING AT THE READING ROOM</p>
          <h2 id="events-title">Reserve your place</h2>
        </div>
        <span className="catalog-note">
          {events.length} {events.length === 1 ? "event" : "events"} ·{" "}
          {totalBookings} {totalBookings === 1 ? "booking" : "bookings"}
        </span>
      </div>

      {members.length ? (
        <label className="event-member-select">
          <span>Booking for</span>
          <select
            onChange={(event) => setSelectedMemberId(event.target.value)}
            value={selectedMemberId}
          >
            <option value="">Choose a library member</option>
            {members.map((member) => (
              <option key={member.id} value={member.id}>
                {member.name}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <p className="empty-state">
          Register a library member before booking an event.
        </p>
      )}

      {events.length ? (
        <div className="event-list">
          {events.map((event) => {
            const remainingSeats = Math.max(
              event.capacity - event.booking_count,
              0,
            );
            const isFull = remainingSeats === 0;

            return (
              <article className="event-card" key={event.id}>
                <button
                  aria-label={`View bookings for ${event.title}`}
                  className="event-card-details"
                  onClick={() => openEventDetails(event.id)}
                  type="button"
                >
                  <span className="event-card-content">
                    <span className="eyebrow">
                      {eventDate(event.starts_at)}
                    </span>
                    <span className="event-card-title">{event.title}</span>
                    <span className="event-card-description">
                      {event.description}
                    </span>
                    <span className="event-booking-count">
                      {event.booking_count}{" "}
                      {event.booking_count === 1 ? "person" : "people"} booked
                    </span>
                    <span
                      className={`event-availability${isFull ? " full" : ""}`}
                    >
                      {isFull
                        ? "Event is full"
                        : `${remainingSeats} ${
                            remainingSeats === 1 ? "place" : "places"
                          } remaining`}
                    </span>
                  </span>
                </button>
                <div className="event-booking-action">
                  <button
                    className="primary-button"
                    disabled={
                      !selectedMemberId ||
                      isFull ||
                      pendingEventId !== null
                    }
                    onClick={() => void bookEvent(event.id)}
                    type="button"
                  >
                    {pendingEventId === event.id
                      ? "Booking..."
                      : isFull
                        ? "Event is full"
                        : "Book a place"}
                  </button>
                  {message?.eventId === event.id ? (
                    <p
                      aria-live="polite"
                      className={`form-message form-message-${message.status}`}
                    >
                      {message.text}
                    </p>
                  ) : null}
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <p className="empty-state">There are no upcoming events yet.</p>
      )}

      {selectedEvent ? (
        <div
          className="event-details-backdrop"
          onClick={closeEventDetails}
        >
          <section
            aria-labelledby="event-details-title"
            aria-modal="true"
            className="event-details-dialog"
            onClick={(event) => event.stopPropagation()}
            role="dialog"
          >
            <div className="event-details-heading">
              <div>
                <p className="eyebrow">EVENT SESSION</p>
                <h2 id="event-details-title">{selectedEvent.title}</h2>
              </div>
              <button
                autoFocus
                aria-label="Close event details"
                className="secondary-button"
                onClick={closeEventDetails}
                type="button"
              >
                Close
              </button>
            </div>
            <p className="event-details-date">
              {eventDate(selectedEvent.starts_at)}
            </p>
            <p className="event-details-capacity">
              {selectedEvent.booking_count} of {selectedEvent.capacity} places
              booked
              {selectedEvent.booking_count >= selectedEvent.capacity
                ? " — Event is full"
                : ""}
            </p>
            <h3 className="event-attendees-title">People who booked</h3>
            {attendeeNotice ? (
              <p aria-live="polite" className="form-message form-message-success">
                {attendeeNotice}
              </p>
            ) : null}
            {isLoadingAttendees ? (
              <p aria-live="polite" className="empty-state">
                Loading bookings...
              </p>
            ) : attendeeError ? (
              <p aria-live="polite" className="form-message form-message-error">
                {attendeeError}
              </p>
            ) : attendees?.length ? (
              <ul className="event-attendee-list">
                {attendees.map((attendee) => (
                  <li className="event-attendee" key={attendee.id}>
                    <div className="event-attendee-info">
                      <span>{attendee.memberName}</span>
                      <time dateTime={attendee.bookedAt}>
                        Booked {eventDate(attendee.bookedAt)}
                      </time>
                    </div>
                    <button
                      aria-label={`Cancel ${attendee.memberName}'s booking for ${selectedEvent.title}`}
                      className="delete-button event-attendee-cancel-button"
                      disabled={pendingCancellationId !== null}
                      onClick={() => void cancelBooking(attendee)}
                      type="button"
                    >
                      {pendingCancellationId === attendee.id
                        ? "Canceling..."
                        : "Cancel booking"}
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="empty-state">No one has booked this event yet.</p>
            )}
          </section>
        </div>
      ) : null}
    </section>
  );
}
