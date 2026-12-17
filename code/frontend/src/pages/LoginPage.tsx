import { useState } from "react";
import { Link, useLocation, useNavigate, type Location } from "react-router-dom";

import { useAuth } from "../auth/AuthContext";
import AuthField from "../auth/AuthField";
import { useFormSubmit, type FieldErrors } from "../hooks/useFormSubmit";

// Only checks that the fields are filled in. The length rule isn't run here, since the backend
// doesn't run it on login either, so every login failure looks the same.
export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  // Where they were headed before ProtectedRoute sent them here, if anywhere. Router state is untyped.
  const destination = (location.state as { from?: Location } | null)?.from?.pathname ?? "/decks";

  // A 401, the usual failure, goes in the banner and doesn't say which half of the pair was wrong
  const { fieldErrors, formError, submitting, handleSubmit } = useFormSubmit({
    validate() {
      const errors: FieldErrors = {};
      if (!email.trim()) errors.email = "Email is required.";
      if (!password) errors.password = "Password is required.";
      return errors;
    },
    async submit() {
      await login({ email: email.trim(), password });
      await navigate(destination, { replace: true });
    },
  });

  return (
    <main className="auth-page">
      <p className="wordmark">Cadence</p>
      <form className="auth-card" onSubmit={handleSubmit} noValidate>
        <h1>Sign in to Cadence</h1>

        {formError && (
          <p className="error-message" role="alert">
            {formError}
          </p>
        )}

        <AuthField
          id="email"
          label="Email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={fieldErrors.email}
          disabled={submitting}
        />

        <AuthField
          id="password"
          label="Password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={fieldErrors.password}
          disabled={submitting}
        />

        <button className="button primary" type="submit" disabled={submitting}>
          {submitting ? "Signing in…" : "Sign in"}
        </button>

        <p className="auth-switch">
          New here? <Link to="/signup">Create an account</Link>
        </p>
      </form>
    </main>
  );
}
