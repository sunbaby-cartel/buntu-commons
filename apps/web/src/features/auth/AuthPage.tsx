import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../../app/auth";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+$/;

export function AuthPage({ register = false }: { register?: boolean }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const auth = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    setError("");
    setPending(false);
    setPassword("");
  }, [register]);

  async function handleValidSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;

    const trimmedName = name.trim();
    const trimmedEmail = email.trim();
    if (register && !trimmedName) {
      setError("Please enter your name.");
      return;
    }
    if (!trimmedEmail || !EMAIL_PATTERN.test(trimmedEmail)) {
      setError("Please enter a valid email address.");
      return;
    }
    if (!password) {
      setError("Please enter your password.");
      return;
    }
    if (register && password.length < 10) {
      setError("Password must be at least 10 characters.");
      return;
    }

    setPending(true);
    setError("");
    try {
      if (register) {
        await auth.register(trimmedName, trimmedEmail, password);
      } else {
        await auth.login(trimmedEmail, password);
      }
      navigate("/board");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Authentication failed.");
    } finally {
      setPending(false);
    }
  }

  const showSignInHint = register && /already exists/i.test(error);

  return (
    <section className="auth-layout">
      <div className="auth-story">
        <span className="eyebrow">WELCOME TO THE COMMONS</span>
        <h1>Good work starts<br />with a little space.</h1>
        <p>A quiet desk. A room for your next big idea.<br />A place to make things happen, together.</p>
        <div className="desk-art" aria-hidden="true">
          <div className="desk-lamp" />
          <div className="desk-book" />
          <div className="desk-top" />
        </div>
        <span className="small">Buntu Commons · Work. Learn. Belong.</span>
      </div>
      <div className="panel auth-panel">
        <span className="eyebrow">MAKE YOURSELF AT HOME</span>
        <h2>{register ? "Join the commons" : "Welcome back"}</h2>
        <p className="muted auth-subtitle">
          {register
            ? "Create your member account to reserve desks and rooms."
            : "Sign in to find your next space."}
        </p>
        <form className="auth-form" noValidate onSubmit={handleValidSubmit}>
          {register && (
            <label>
              Your name
              <input required maxLength={120} placeholder="e.g. Amina Okafor"
                value={name} onChange={(event) => setName(event.target.value)}
                autoComplete="name" disabled={pending} />
            </label>
          )}
          <label>
            Email
            <input type="email" required maxLength={254} placeholder="you@example.com"
              value={email} onChange={(event) => setEmail(event.target.value)}
              autoComplete="email" disabled={pending} />
          </label>
          <label>
            Password
            <input type="password" required minLength={register ? 10 : 1} maxLength={128}
              placeholder={register ? "At least 10 characters" : "Enter your password"}
              value={password} onChange={(event) => setPassword(event.target.value)}
              autoComplete={register ? "new-password" : "current-password"}
              disabled={pending} />
          </label>
          {register && <p className="field-hint">Use at least 10 characters.</p>}
          <div className="auth-feedback" aria-live="polite">
            {error && (
              <p role="alert" className="error auth-error">
                <span>{error}</span>
                {showSignInHint && <> <Link to="/login">Sign in instead</Link></>}
              </p>
            )}
          </div>
          <button className="primary" type="submit" disabled={pending} aria-busy={pending}>
            {pending
              ? register ? "Creating account…" : "Signing in…"
              : register ? "Create account" : "Sign in"}
          </button>
        </form>
        <p className="small muted auth-switch">
          {register ? "Already a member?" : "New around here?"}{" "}
          <Link to={register ? "/login" : "/register"}>
            {register ? "Sign in" : "Become a member"}
          </Link>
        </p>
      </div>
    </section>
  );
}
