import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../../app/auth";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+$/;

export function AuthPage({ register = false }: { register?: boolean }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [invalidField, setInvalidField] = useState<"name" | "email" | "password" | null>(null);
  const [pending, setPending] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const auth = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const registrationSubmitted = !register && location.state?.registrationSubmitted === true;

  useEffect(() => {
    setError("");
    setInvalidField(null);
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
      setInvalidField("name");
      nameRef.current?.focus();
      return;
    }
    if (!trimmedEmail || !EMAIL_PATTERN.test(trimmedEmail)) {
      setError("Please enter a valid email address.");
      setInvalidField("email");
      emailRef.current?.focus();
      return;
    }
    if (!password) {
      setError("Please enter your password.");
      setInvalidField("password");
      passwordRef.current?.focus();
      return;
    }
    if (register && Array.from(password).length < 15) {
      setError("Password must be at least 15 characters.");
      setInvalidField("password");
      passwordRef.current?.focus();
      return;
    }
    if (new TextEncoder().encode(password).length > 1024) {
      setError("Password is too long. Try a shorter one.");
      setInvalidField("password");
      passwordRef.current?.focus();
      return;
    }

    setPending(true);
    setError("");
    setInvalidField(null);
    try {
      if (register) {
        await auth.register(trimmedName, trimmedEmail, password);
        navigate("/login", { replace: true, state: { registrationSubmitted: true } });
      } else {
        await auth.login(trimmedEmail, password);
        navigate("/board");
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Authentication failed.");
    } finally {
      setPending(false);
    }
  }

  function clearFieldError(field: "name" | "email" | "password") {
    if (invalidField === field) {
      setInvalidField(null);
      setError("");
    }
  }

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
        {registrationSubmitted && (
          <p role="status" className="notice">
            If your details were eligible, your registration was received. You can try signing in.
          </p>
        )}
        <form className="auth-form" noValidate onSubmit={handleValidSubmit}>
          {register && (
            <label>
              Your name
              <input ref={nameRef} name="name" required maxLength={120} placeholder="e.g. Judith Kerubo"
                aria-invalid={invalidField === "name"} aria-describedby={invalidField === "name" ? "auth-form-error" : undefined}
                value={name} onChange={(event) => { setName(event.target.value); clearFieldError("name"); }}
                autoComplete="name" disabled={pending} />
            </label>
          )}
          <label>
            Email
            <input ref={emailRef} name="email" type="email" required maxLength={254} placeholder="you@example.com"
              aria-invalid={invalidField === "email"} aria-describedby={invalidField === "email" ? "auth-form-error" : undefined}
              value={email} onChange={(event) => { setEmail(event.target.value); clearFieldError("email"); }}
              autoComplete="username" spellCheck={false} disabled={pending} />
          </label>
          <label>
            Password
            <input ref={passwordRef} name="password" type="password" required minLength={register ? 15 : 1} maxLength={1024}
              placeholder={register ? "At least 15 characters" : "Enter your password"}
              aria-invalid={invalidField === "password"}
              aria-describedby={[register ? "password-guidance" : null, invalidField === "password" ? "auth-form-error" : null].filter(Boolean).join(" ") || undefined}
              value={password} onChange={(event) => { setPassword(event.target.value); clearFieldError("password"); }}
              autoComplete={register ? "new-password" : "current-password"}
              disabled={pending} />
          </label>
          {register && <p id="password-guidance" className="field-hint">Use at least 15 characters.</p>}
          <div className="auth-feedback" aria-live="polite">
            {error && (
              <p id="auth-form-error" className="error auth-error">{error}</p>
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
