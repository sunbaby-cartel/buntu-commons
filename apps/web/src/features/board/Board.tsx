import { useEffect, useRef, useState } from "react";
import type {
  AvailabilityDto,
  Page,
  LocationDto,
} from "@buntu-commons/contracts";
import { post, useData, useLocations } from "../../lib/api";
import { connectBoard } from "../../lib/realtime";
import { ResourceCard } from "../../components/ResourceCard";
import { toBookingInstant, boundaryDelay } from "../../lib/time";
export function Board({ browse = false }: { browse?: boolean }) {
  const { data: locations } = useLocations();
  const [locationId, setLocation] = useState(""),
    [type, setType] = useState(""),
    [amenity, setAmenity] = useState(""),
    [state, setState] = useState("connecting"),
    [tick, setTick] = useState(0),
    [start, setStart] = useState(""),
    [end, setEnd] = useState(""),
    [formError, setFormError] = useState("");
  const debounce = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const wasDisconnected = useRef(false);
  const [interval, setIntervalQuery] = useState("");
  const [page, setPage] = useState(1);
  const q = new URLSearchParams({
    page: String(page),
    pageSize: "12",
    ...(locationId ? { locationId } : {}),
    ...(type ? { type } : {}),
    ...(amenity ? { amenity } : {}),
  });
  const { data, error, refresh } = useData<Page<AvailabilityDto>>(
    "/resources/availability?" + q.toString() + interval,
    { retainOnRefresh: true, refreshKey: tick },
  );
  const [lastSync, setLastSync] = useState("");
  useEffect(() => {
    if (data) setLastSync(new Date().toLocaleTimeString());
  }, [data]);
  useEffect(() => {
    if (browse) return;
    const connection = connectBoard({
      getTicket: () => post("/auth/ws-ticket"),
      onState: (s) => {
        setState(s);
        if (s === "disconnected") {
          wasDisconnected.current = true;
        } else if (s === "live" && wasDisconnected.current) {
          wasDisconnected.current = false;
          setTick((t) => t + 1);
        }
      },
      onInvalidation: () => {
        clearTimeout(debounce.current);
        debounce.current = setTimeout(() => setTick((t) => t + 1), 100);
      },
    });
    const ms = Number(import.meta.env.VITE_RECONCILE_MS ?? 60000);
    const reconciliation =
      ms > 0 ? setInterval(() => setTick((t) => t + 1), ms) : undefined;
    return () => {
      connection.close();
      clearInterval(reconciliation);
      clearTimeout(debounce.current);
    };
  }, [browse]);
  useEffect(() => {
    if (browse || !data) return;
    const future = data.items
      .flatMap((i) => (i.nextChangeAt ? [+new Date(i.nextChangeAt)] : []))
      .filter((t) => t > Date.now());
    const next = future.length ? Math.min(...future) : Date.now() + 60000;
    const timer = setTimeout(refresh, boundaryDelay(next, Date.now()));
    return () => clearTimeout(timer);
  }, [data, browse, refresh]);
  const counts = {
    available: data?.items.filter((i) => i.status === "AVAILABLE").length ?? 0,
    reserved: data?.items.filter((i) => i.status === "RESERVED").length ?? 0,
    checked: data?.items.filter((i) => i.status === "CHECKED_IN").length ?? 0,
  };
  return (
    <>
      <header className="page-heading board-heading">
        <div>
          <span className="eyebrow">A PLACE FOR YOUR NEXT CHAPTER</span>
          <h1>{browse ? "Find your space." : "Room to do your best work."}</h1>
          <p className="muted">
            Desks for deep focus. Rooms for fresh ideas. A commons for everyone.
          </p>
        </div>
        <span
          className={
            "connection " + (state === "live" && !error ? "connected" : "")
          }
        >
          {browse
            ? "Choose your time"
            : error
              ? "○ Snapshot stale · refresh failed"
              : state === "live"
                ? "● Live updates"
                : state === "connecting"
                  ? "◌ Connecting…"
                  : "○ Disconnected · data may be stale"}
        </span>
      </header>
      <section className="stats" aria-label="Resources on this page">
        <div>
          <span className="muted">Available on this page</span>
          <strong>
            {counts.available.toString().padStart(2, "0")}
            <small>ready when you are</small>
          </strong>
        </div>
        <div>
          <span className="muted">Reserved</span>
          <strong>
            {counts.reserved.toString().padStart(2, "0")}
            <small>plans in motion</small>
          </strong>
        </div>
        <div>
          <span className="muted">Checked in</span>
          <strong>
            {counts.checked.toString().padStart(2, "0")}
            <small>settled into a session</small>
          </strong>
        </div>
        <div className="stats-note">
          <span className="sun" aria-hidden="true">
            ☼
          </span>
          <p>
            Make a little room
            <br />
            for something good.
          </p>
        </div>
      </section>
      <section className="space-section">
        <div className="section-title">
          <div>
            <h2>{browse ? "Explore the commons" : "Around the commons"}</h2>
            <p className="small muted">
              {browse
                ? "Select an interval to check availability."
                : "Reservation status now — not sensor-measured physical occupancy."}
            </p>
          </div>
          <span className="small muted">
            {data ? data.total + " spaces" : ""}
          </span>
        </div>
        <form
          className="filter-bar"
          onSubmit={(e) => {
            e.preventDefault();
            setFormError("");
            try {
              if ((start && !end) || (!start && end)) {
                throw Error("Select both a start and end time.");
              }
              if (start && end) {
                const tz =
                  locations?.find((l) => l.id === locationId)?.timezone ??
                  "Africa/Nairobi";
                const s = toBookingInstant(start, tz),
                  en = toBookingInstant(end, tz);
                if (+new Date(en) <= +new Date(s))
                  throw Error("End must be after start");
                setIntervalQuery(
                  "&startsAt=" +
                    encodeURIComponent(s) +
                    "&endsAt=" +
                    encodeURIComponent(en),
                );
              } else setIntervalQuery("");
              setPage(1);
              setTick((t) => t + 1);
            } catch (e) {
              setFormError((e as Error).message);
            }
          }}
        >
          <label>
            Location
            <select
              value={locationId}
              onChange={(e) => {
                setLocation(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All locations</option>
              {locations?.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                  {!l.active ? " (inactive)" : ""}
                </option>
              ))}
            </select>
          </label>
          <label>
            Space type
            <select
              value={type}
              onChange={(e) => {
                setType(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All spaces</option>
              <option value="DESK">Desks</option>
              <option value="MEETING_ROOM">Meeting rooms</option>
              <option value="TRAINING_SEAT">Training seats</option>
            </select>
          </label>
          <label>
            Amenity
            <input
              placeholder="e.g. Power"
              value={amenity}
              onChange={(e) => {
                setAmenity(e.target.value);
                setPage(1);
              }}
            />
          </label>
          {browse && (
            <>
              <label>
                Start (
                {locations?.find((l) => l.id === locationId)?.timezone ??
                  "Africa/Nairobi"}
                )
                <input
                  type="datetime-local"
                  value={start}
                  onChange={(e) => setStart(e.target.value)}
                />
              </label>
              <label>
                End
                <input
                  type="datetime-local"
                  value={end}
                  onChange={(e) => setEnd(e.target.value)}
                />
              </label>
              <button className="primary" type="submit">
                Check availability
              </button>
            </>
          )}
          {(locationId || type || amenity || start || end || interval) && (
            <button
              type="button"
              onClick={() => {
                setLocation("");
                setType("");
                setAmenity("");
                setStart("");
                setEnd("");
                setIntervalQuery("");
                setFormError("");
                setPage(1);
              }}
            >
              Clear
            </button>
          )}
        </form>
        {formError && (
          <p className="error" role="alert">
            {formError}
          </p>
        )}
        {error && (
          <p className="error" role="alert">
            {error}{" "}
            <button type="button" onClick={refresh}>
              Try again
            </button>
          </p>
        )}
        {!data && !error && <p className="loading">Finding a little space…</p>}
        {data?.items.length === 0 && (
          <div className="panel">
            <h3>No matching spaces</h3>
            <p className="muted">
              Try another location, clear your filters, or ask an administrator
              to add spaces.
            </p>
          </div>
        )}
        <div className="resource-grid">
          {data?.items.map((item) => (
            <ResourceCard item={item} key={item.resource.id} />
          ))}
        </div>
        {data && (
          <div className="pagination">
            <button disabled={page === 1} onClick={() => setPage((p) => p - 1)}>
              Previous
            </button>
            <span>
              Page {page} of {Math.max(1, Math.ceil(data.total / data.pageSize))}
            </span>
            <button
              disabled={page * data.pageSize >= data.total}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </button>
          </div>
        )}
        <p className="small muted">
          {lastSync ? "Last synchronized " + lastSync + " · " : ""}Times and
          reservations are validated by the server.
        </p>
      </section>
    </>
  );
}
