CREATE TABLE IF NOT EXISTS events (
  id serial primary key,
  title text not null,
  description text not null,
  starts_at timestamptz not null,
  capacity integer not null check (capacity > 0)
);

CREATE TABLE IF NOT EXISTS bookings (
  id serial primary key,
  event_id integer not null references events (id) on delete cascade,
  member_id integer not null references members (id),
  booked_at timestamptz not null default current_timestamp,
  unique (event_id, member_id)
);
