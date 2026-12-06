import { useState } from "react";
import type {
  ResourceDto,
  LocationDto,
  Page,
  UserDto,
} from "@buntu-commons/contracts";
import { request, useData, useLocations } from "../../lib/api";
export function Admin({ mode }: { mode: "resources" | "locations" | "users" }) {
  const { data: locations } = useLocations();
  const [page, setPage] = useState(1),
    [search, setSearch] = useState("");
  const { data, error, refresh } = useData<unknown>(
    "/" +
      mode +
      "?" +
      new URLSearchParams({
        page: String(page),
        pageSize: "20",
        search,
      }).toString(),
  );
  const [message, setMessage] = useState(""),
    [actionError, setActionError] = useState(""),
    [pending, setPending] = useState(false),
    [editing, setEditing] = useState<string | null>(null);
  const [name, setName] = useState(""),
    [locationId, setLocation] = useState(""),
    [type, setType] = useState("DESK"),
    [capacity, setCapacity] = useState(1),
    [amenities, setAmenities] = useState("Power"),
    [timezone, setTimezone] = useState("Africa/Nairobi");
  async function change(path: string, body: unknown, method = "PATCH") {
    setPending(true);
    setMessage("");
    setActionError("");
    try {
      await request(path, { method, body: JSON.stringify(body) });
      refresh();
      setMessage("Saved.");
      return true;
    } catch (e) {
      setActionError((e as Error).message);
      return false;
    } finally {
      setPending(false);
    }
  }
  const resources =
      mode === "resources" ? (data as Page<ResourceDto> | null)?.items : [],
    places =
      mode === "locations" ? (data as Page<LocationDto> | null)?.items : [],
    users =
      mode === "users"
        ? (data as Page<UserDto & { active: boolean }> | null)?.items
        : [];
  return (
    <>
      <header className="page-heading">
        <span className="eyebrow">CARE FOR THE COMMONS</span>
        <h1>Manage {mode}</h1>
        <p className="muted">
          Keep the space welcoming, useful, and ready for everyone.
        </p>
      </header>
      <div className="filter-bar">
        <label>
          Search {mode}
          <input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder={mode === "users" ? "Name or email" : "Name"}
          />
        </label>
      </div>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {actionError && (
        <p role="alert" className="error">
          {actionError}
        </p>
      )}
      {message && (
        <p role="status" className="notice">
          {message}
        </p>
      )}
      {mode !== "users" && (
        <form
          className="panel admin-form"
          onSubmit={async (e) => {
            e.preventDefault();
            const body =
              mode === "locations"
                ? { name: name.trim(), timezone: timezone.trim() }
                : {
                    name: name.trim(),
                    capacity,
                    amenities: amenities
                      .split(",")
                      .map((a) => a.trim())
                      .filter(Boolean),
                    ...(!editing
                      ? { locationId: locationId || locations?.[0]?.id, type }
                      : {}),
                  };
            const ok = await change(
              "/" + mode + (editing ? "/" + editing : ""),
              body,
              editing ? "PATCH" : "POST",
            );
            if (ok) {
              setEditing(null);
              setName("");
            }
          }}
        >
          <h2>
            {editing ? "Edit" : "Add"}{" "}
            {mode === "locations" ? "location" : "space"}
          </h2>
          {mode === "resources" && !editing && locations && locations.length === 0 && (
            <p className="small muted" style={{ width: "100%", margin: 0 }}>
              Create an active location first before adding spaces.
            </p>
          )}
          <label>
            Name
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          {mode === "locations" ? (
            <label>
              IANA timezone
              <input
                required
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
              />
            </label>
          ) : (
            <>
              <label>
                Location
                <select
                  disabled={!!editing}
                  value={locationId || locations?.[0]?.id || ""}
                  onChange={(e) => setLocation(e.target.value)}
                >
                  {locations?.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Type
                <select
                  disabled={!!editing}
                  value={type}
                  onChange={(e) => setType(e.target.value)}
                >
                  <option value="DESK">Desk</option>
                  <option value="MEETING_ROOM">Meeting room</option>
                  <option value="TRAINING_SEAT">Training seat</option>
                </select>
              </label>
              <label>
                Capacity
                <input
                  type="number"
                  min={1}
                  max={1000}
                  value={capacity}
                  onChange={(e) => setCapacity(Number(e.target.value))}
                />
              </label>
              <label>
                Amenities (comma-separated)
                <input
                  value={amenities}
                  onChange={(e) => setAmenities(e.target.value)}
                />
              </label>
            </>
          )}
          <button
            className="primary"
            type="submit"
            disabled={
              pending ||
              (mode === "resources" && !editing && locations?.length === 0)
            }
          >
            {pending ? "Saving…" : editing ? "Save changes" : "Create"}
          </button>
          {editing && (
            <button
              type="button"
              onClick={() => {
                setEditing(null);
                setName("");
              }}
            >
              Cancel edit
            </button>
          )}
        </form>
      )}
      <div className="admin-list">
        {resources?.map((r) => (
          <article className="panel admin-row" key={r.id}>
            <div>
              <h2>{r.name}</h2>
              <p className="small muted">
                {r.type} · {r.status}
              </p>
            </div>
            <div className="action-row">
              <button
                disabled={pending}
                onClick={() => {
                  setEditing(r.id);
                  setName(r.name);
                  setLocation(r.locationId);
                  setType(r.type);
                  setCapacity(r.capacity);
                  setAmenities(r.amenities.join(", "));
                }}
              >
                Edit
              </button>
              <button
                disabled={pending}
                onClick={() =>
                  change("/resources/" + r.id, {
                    status: r.status === "ACTIVE" ? "OUT_OF_SERVICE" : "ACTIVE",
                  })
                }
              >
                {r.status === "ACTIVE" ? "Mark out of service" : "Activate"}
              </button>
              <button
                disabled={pending}
                onClick={() =>
                  change("/resources/" + r.id, { status: "ARCHIVED" })
                }
              >
                Archive
              </button>
            </div>
            <p className="small muted">
              Existing reservations are retained when disabling. Review them at
              the front desk.
            </p>
          </article>
        ))}
        {places?.map((l) => (
          <article className="panel admin-row" key={l.id}>
            <div>
              <h2>{l.name}</h2>
              <p className="small muted">
                {l.timezone} · {l.active ? "Active" : "Inactive"}
              </p>
            </div>
            <button
              disabled={pending}
              onClick={() => {
                setEditing(l.id);
                setName(l.name);
                setTimezone(l.timezone);
              }}
            >
              Edit
            </button>
            <button
              disabled={pending}
              onClick={() =>
                change("/locations/" + l.id, { active: !l.active })
              }
            >
              {l.active ? "Deactivate" : "Activate"}
            </button>
          </article>
        ))}
        {users?.map((u) => (
          <article className="panel admin-row" key={u.id}>
            <div>
              <h2>{u.name}</h2>
              <p className="small muted">{u.email}</p>
            </div>
            <label>
              Role for {u.name}
              <select
                disabled={pending}
                value={u.role}
                onChange={(e) =>
                  change("/users/" + u.id, { role: e.target.value })
                }
              >
                <option>MEMBER</option>
                <option>STAFF</option>
                <option>ADMIN</option>
              </select>
            </label>
            <button
              disabled={pending}
              onClick={() => change("/users/" + u.id, { active: !u.active })}
            >
              {u.active ? "Disable" : "Enable"}
            </button>
          </article>
        ))}
      </div>
      {!data && !error && <p className="loading">Loading…</p>}
      {data && (data as Page<unknown>).items.length === 0 && (
        <div className="panel" style={{ marginTop: "18px" }}>
          <h2>No {mode} found</h2>
          <p className="muted">
            {search
              ? "Try clearing your search filter."
              : `No ${mode} have been added yet.`}
          </p>
        </div>
      )}
      {data && (
        <div className="pagination">
          <button disabled={page === 1} onClick={() => setPage((p) => p - 1)}>
            Previous
          </button>
          <span>
            Page {page} of{" "}
            {Math.max(
              1,
              Math.ceil(
                (data as Page<unknown>).total /
                  (data as Page<unknown>).pageSize,
              ),
            )}{" "}
            · {(data as Page<unknown>).total} {mode}
          </span>
          <button
            disabled={
              page * (data as Page<unknown>).pageSize >=
              (data as Page<unknown>).total
            }
            onClick={() => setPage((p) => p + 1)}
          >
            Next
          </button>
        </div>
      )}
    </>
  );
}
