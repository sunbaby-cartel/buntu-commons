import { NavLink, Navigate, Route, Routes } from "react-router-dom";
import type { ReactNode } from "react";
import { AuthProvider, useAuth } from "./app/auth";
import { ThemeSelector } from "./app/ThemeSelector";
import { ThemeProvider } from "./app/theme";
import { AuthPage } from "./features/auth/AuthPage";
import { Board } from "./features/board/Board";
import { SpaceDetails } from "./features/spaces/SpaceDetails";
import { Bookings, BookingDetails } from "./features/bookings/Bookings";
import { CheckIn } from "./features/staff/CheckIn";
import { Admin } from "./features/admin/Admin";
function Protected({
  children,
  role,
}: {
  children: ReactNode;
  role?: "staff" | "admin";
}) {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (
    (role === "admin" && user.role !== "ADMIN") ||
    (role === "staff" && user.role === "MEMBER")
  )
    return (
      <section className="panel">
        <h1>Not available for this account</h1>
        <p>You do not have permission to view this page.</p>
      </section>
    );
  return children;
}
function Shell() {
  const { user, logout } = useAuth();
  return (
    <div className={user ? "app-shell" : "guest-shell"}>
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      <header className="sidebar">
        <NavLink className="brand" to={user ? "/board" : "/login"}>
          <span className="brand-mark" aria-hidden="true">
            b.
          </span>
          <span>
            Buntu<span className="brand-sub">COMMONS</span>
          </span>
        </NavLink>
        <ThemeSelector />
        {user && (
          <>
            <div className="venue-tag">
              <span className="venue-dot" aria-hidden="true" /> THE COMMONS{" "}
              <span className="small" aria-hidden="true">
                ↗
              </span>
            </div>
            <nav aria-label="Primary">
              <span className="nav-caption">YOUR WORKDAY</span>
              <NavLink to="/board">
                <span aria-hidden="true">▦</span>Live board
              </NavLink>
              <NavLink to="/spaces">
                <span aria-hidden="true">⌕</span>Explore spaces
              </NavLink>
              <NavLink to="/bookings">
                <span aria-hidden="true">▤</span>My bookings
              </NavLink>
              {user.role !== "MEMBER" && (
                <>
                  <span className="nav-caption">FRONT DESK</span>
                  <NavLink to="/staff">
                    <span aria-hidden="true">◫</span>Bookings
                  </NavLink>
                  <NavLink to="/staff/check-in">
                    <span aria-hidden="true">⌗</span>Check-in
                  </NavLink>
                </>
              )}
              {user.role === "ADMIN" && (
                <>
                  <span className="nav-caption">ADMINISTRATION</span>
                  <NavLink to="/admin/locations">Locations</NavLink>
                  <NavLink to="/admin/resources">Resources</NavLink>
                  <NavLink to="/admin/users">People & roles</NavLink>
                </>
              )}
            </nav>
            <div className="sidebar-bottom">
              <div className="belong-note">
                <span aria-hidden="true">✳</span>
                <p>
                  A little space.
                  <br />A lot of possibility.
                </p>
              </div>
              <div className="account">
                <span className="avatar" aria-hidden="true">
                  {user.name.charAt(0).toUpperCase()}
                </span>
                <div>
                  <strong>{user.name}</strong>
                  <span>{user.role.toLowerCase()}</span>
                </div>
                <button aria-label="Sign out" title="Sign out" onClick={logout}>
                  ↪
                </button>
              </div>
            </div>
          </>
        )}
      </header>
      <div className="workspace">
        {user && (
          <div className="topbar">
            <span>WORK. LEARN. BELONG.</span>
            <span>
              A good place to begin <i aria-hidden="true">☼</i>
              <button className="mobile-signout" onClick={logout}>
                Sign out
              </button>
            </span>
          </div>
        )}
        <main id="main-content" tabIndex={-1}>
          <Routes>
            <Route
              path="/login"
              element={
                user ? <Navigate to="/board" replace /> : <AuthPage key="login" />
              }
            />
            <Route
              path="/register"
              element={
                user ? (
                  <Navigate to="/board" replace />
                ) : (
                  <AuthPage key="register" register />
                )
              }
            />
            <Route
              path="/board"
              element={
                <Protected>
                  <Board key="live-board" />
                </Protected>
              }
            />
            <Route
              path="/spaces"
              element={
                <Protected>
                  <Board key="space-browser" browse />
                </Protected>
              }
            />
            <Route
              path="/spaces/:id"
              element={
                <Protected>
                  <SpaceDetails />
                </Protected>
              }
            />
            <Route
              path="/bookings"
              element={
                <Protected>
                  <Bookings key="member-bookings" />
                </Protected>
              }
            />
            <Route
              path="/bookings/:id"
              element={
                <Protected>
                  <BookingDetails />
                </Protected>
              }
            />
            <Route
              path="/staff"
              element={
                <Protected role="staff">
                  <Bookings key="staff-bookings" staff />
                </Protected>
              }
            />
            <Route
              path="/staff/check-in"
              element={
                <Protected role="staff">
                  <CheckIn />
                </Protected>
              }
            />
            {(["locations", "resources", "users"] as const).map((mode) => (
              <Route
                key={mode}
                path={"/admin/" + mode}
                element={
                  <Protected role="admin">
                    <Admin key={mode} mode={mode} />
                  </Protected>
                }
              />
            ))}
            <Route
              path="*"
              element={<Navigate to={user ? "/board" : "/login"} replace />}
            />
          </Routes>
        </main>
        <footer className="footer">
          <span>Buntu Commons</span>
          <span>Room for everyone. Space for what matters.</span>
        </footer>
      </div>
    </div>
  );
}
export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <Shell />
      </AuthProvider>
    </ThemeProvider>
  );
}
