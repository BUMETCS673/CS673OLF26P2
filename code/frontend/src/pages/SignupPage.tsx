import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import { useAuth } from "../auth/AuthContext";
import AuthField from "../auth/AuthField";
import { useFormSubmit, type FieldErrors } from "../hooks/useFormSubmit";
import {
  MAX_DISPLAY_NAME_LENGTH,
  MAX_EMAIL_LENGTH,
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
  validateDisplayName,
  validateEmail,
  validatePassword,
} from "../auth/validation";

// Registering signs in as well, since the backend sets the session cookie on the 201, so this goes
// straight to the deck list.
export default function SignupPage() {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");

  const { fieldErrors, formError, submitting, handleSubmit } = useFormSubmit({
    validate() {
      const errors: FieldErrors = {};
      const emailError = validateEmail(email);
      const passwordError = validatePassword(password);
      const displayNameError = validateDisplayName(displayName);
      if (emailError) errors.email = emailError;
      if (passwordError) errors.password = passwordError;
      if (displayNameError) errors.display_name = displayNameError;
      return errors;
    },
    async submit() {
      await register({ email: email.trim(), password, displayName });
      await navigate("/decks", { replace: true });
    },
    // A taken email shows next to the email field, not in the banner
    errorFields: { conflict: "email" },
  });

  return (
    <main className="auth-page">
      <p className="wordmark">Cadence</p>
      <form className="auth-card" onSubmit={handleSubmit} noValidate>
        <h1>Create your account</h1>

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
          maxLength={MAX_EMAIL_LENGTH}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={fieldErrors.email}
          disabled={submitting}
        />

        <AuthField
          id="display_name"
          label={<>Display name <span className="optional">(optional)</span></>}
          type="text"
          autoComplete="nickname"
          maxLength={MAX_DISPLAY_NAME_LENGTH}
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          error={fieldErrors.display_name}
          disabled={submitting}
        />

        <AuthField
          id="password"
          label="Password"
          type="password"
          autoComplete="new-password"
          maxLength={MAX_PASSWORD_LENGTH}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={fieldErrors.password}
          hint={`At least ${MIN_PASSWORD_LENGTH} characters.`}
          disabled={submitting}
        />

        <button className="button primary" type="submit" disabled={submitting}>
          {submitting ? "Creating account…" : "Create account"}
        </button>

        <p className="auth-switch">
          Already have an account? <Link to="/login">Sign in</Link>
        </p>
      </form>
    </main>
  );
}
