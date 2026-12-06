import { formatTime } from "../lib/time";
import { Link } from "react-router-dom";
import type { AvailabilityDto } from "@buntu-commons/contracts";
export const labels: Record<string, string> = {
  AVAILABLE: "Available",
  RESERVED: "Reserved",
  CHECKED_IN: "Checked in",
  OUT_OF_SERVICE: "Out of service",
};
export function ResourceCard({ item }: { item: AvailabilityDto }) {
  const r = item.resource;
  return (
    <article
      className={
        "resource-card " + (r.type === "MEETING_ROOM" ? "room" : "desk")
      }
    >
      <div className="resource-illustration" aria-hidden="true">
        <svg viewBox="0 0 180 100">
          <path d="M30 63h120v8H30zM40 71v20M140 71v20" />
          <rect x="65" y="23" width="50" height="34" rx="4" />
          <path d="M90 57v6M75 63h30" />
          {r.type === "MEETING_ROOM" ? (
            <>
              <path d="M15 45v29h15M165 45v29h-15M70 84v12M110 84v12" />
            </>
          ) : (
            <>
              <path d="M125 38v25M125 38l15-12M136 25l10 8" />
              <rect x="45" y="50" width="12" height="13" rx="2" />
            </>
          )}
        </svg>
        <span className={"badge " + item.status.toLowerCase()}>
          <i aria-hidden="true" />
          {labels[item.status]}
        </span>
      </div>
      <div className="resource-body">
        <div className="resource-meta">
          {r.type.replaceAll("_", " ")} <span aria-hidden="true">↗</span>
        </div>
        <h3>{r.name}</h3>
        <p className="muted small">
          {r.location?.name ?? "Buntu Commons"} · {r.capacity}{" "}
          {r.capacity === 1 ? "person" : "people"}
        </p>
        {item.upcomingStartsAt && (
          <p className="upcoming small">
            Next reservation:{" "}
            {formatTime(item.upcomingStartsAt, r.location?.timezone)}
            {item.upcomingStatus === "CHECKED_IN" ? " · Arrival verified" : ""}
          </p>
        )}
        <div className="amenities">
          {r.amenities.map((a) => (
            <span key={a}>{a}</span>
          ))}
        </div>
        <Link className="button" to={"/spaces/" + r.id}>
          View space & reserve <span>→</span>
        </Link>
      </div>
    </article>
  );
}
