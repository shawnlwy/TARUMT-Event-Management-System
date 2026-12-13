/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import PasswordInput from "../../components/account/PasswordInput";
import OtpInput from "../../components/account/OtpInput";
import { useAuth } from "../../context/useAuth";
import { useUi } from "../../context/useUi";
import { authApi } from "../../api/authApi";
import { getApiError } from "../../utils/apiError";
import { getToken, removeToken } from "../../utils/authStorage";
import { validNewPassword } from "../../utils/passwordPolicy";

const emptyForm = () => ({
  current_password: "",
  password: "",
  password_confirmation: "",
});
const emptyOtp = () => Array(6).fill("");

function readChallenge(data) {
  if (
    typeof data?.challenge_id !== "string" ||
    !/^[a-f0-9]{64}$/.test(data.challenge_id) ||
    !Number.isFinite(data.expires_in) ||
    !Number.isFinite(data.resend_after)
  ) {
    throw new Error("Invalid verification response.");
  }
  const now = Date.now();
  return {
    id: data.challenge_id,
    expiresAt: now + Math.max(0, data.expires_in) * 1000,
    resendAt: now + Math.max(0, data.resend_after) * 1000,
  };
}

function ChangePasswordPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { notify } = useUi();
  const [form, setForm] = useState(emptyForm);
  const [challenge, setChallenge] = useState(null);
  const [otp, setOtp] = useState(emptyOtp);
  const [now, setNow] = useState(Date.now);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (!challenge) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [challenge]);

  const seconds = challenge
    ? Math.max(0, Math.ceil((challenge.expiresAt - now) / 1000))
    : 0;
  const resendSeconds = challenge
    ? Math.max(0, Math.ceil((challenge.resendAt - now) / 1000))
    : 0;

  function handleChange(event) {
    const { name, value } = event.target;
    setForm((previous) => ({ ...previous, [name]: value }));
  }

  async function handleStart(event) {
    event.preventDefault();
    if (loading) return;
    setError("");
    setNotice("");
    if (!validNewPassword(form.password)) {
      setError(
        "Use 8–20 characters, including uppercase, lowercase, a number and a symbol (maximum 72 bytes).",
      );
      return;
    }
    if (form.password === form.current_password) {
      setError("New password must be different from your current password.");
      return;
    }
    if (form.password !== form.password_confirmation) {
      setError("The passwords do not match.");
      return;
    }
    setLoading(true);
    try {
      const response = await authApi.changePassword(form);
      const next = readChallenge(response.data);
      setForm(emptyForm());
      setOtp(emptyOtp());
      setNow(Date.now());
      setChallenge(next);
      setNotice("Verification code sent to your account email.");
    } catch (err) {
      setError(getApiError(err));
    } finally {
      setLoading(false);
    }
  }

  async function handleResend() {
    if (!challenge || loading || Date.now() < challenge.resendAt) return;
    setError("");
    setNotice("");
    setLoading(true);
    try {
      const response = await authApi.resendPasswordChange({
        challenge_id: challenge.id,
      });
      const next = readChallenge(response.data);
      setOtp(emptyOtp());
      setNow(Date.now());
      setChallenge(next);
      setNotice("A new verification code has been sent. Use the latest email.");
    } catch (err) {
      if (err.response?.status === 429) {
        const delay = Number(
          err.response.data?.retry_after ??
            err.response.headers?.["retry-after"],
        );
        if (Number.isFinite(delay) && delay > 0) {
          const nextSend = Date.now() + delay * 1000;
          setNow(Date.now());
          setChallenge((previous) => ({ ...previous, resendAt: nextSend }));
        }
      }
      setError(getApiError(err));
    } finally {
      setLoading(false);
    }
  }

  async function handleVerify(event) {
    event.preventDefault();
    if (!challenge || loading) return;
    setError("");
    setNotice("");
    if (Date.now() >= challenge.expiresAt) {
      setNow(Date.now());
      setError("The verification code has expired. Request a new code.");
      return;
    }
    if (!/^\d{6}$/.test(otp.join(""))) {
      setError("Enter the complete 6-digit verification code.");
      return;
    }
    setLoading(true);
    try {
      const requestToken = getToken();
      await authApi.verifyPasswordChange({
        challenge_id: challenge.id,
        otp: otp.join(""),
      });
      if (getToken() !== requestToken) return;
      setOtp(emptyOtp());
      setChallenge(null);
      notify("Password changed successfully. Please sign in again.");
      removeToken();
      navigate("/login", { replace: true });
    } catch (err) {
      setError(getApiError(err));
    } finally {
      setLoading(false);
    }
  }

  function cancelVerification() {
    setChallenge(null);
    setOtp(emptyOtp());
    setForm(emptyForm());
    setError("");
    setNotice("");
  }

  return (
    <div className="account-page">
      <div className="account-page-heading">
        <h1>Security</h1>
        <p>Manage your password and keep your account secure.</p>
      </div>

      <section className="account-card security-card">
        <div className="account-card-heading">
          <h2>{challenge ? "Verify Password Change" : "Change Password"}</h2>
          <p>
            {challenge
              ? "Enter the code sent to your account email."
              : "Update your account password securely."}
          </p>
        </div>
        {error && (
          <div className="auth-error" role="alert">
            {error}
          </div>
        )}
        {notice && (
          <div className="auth-success" role="status">
            {notice}
          </div>
        )}

        {challenge ? (
          <form className="account-form" onSubmit={handleVerify}>
            <div className="otp-email-box">
              <span>Verification email</span>
              <strong>{user?.email}</strong>
            </div>
            <div className="otp-field">
              <label>Verification Code</label>
              <OtpInput
                value={otp}
                onChange={setOtp}
                disabled={loading || seconds === 0}
              />
              <p className={`otp-expiry${seconds === 0 ? " otp-expired" : ""}`}>
                {seconds
                  ? `Code expires in ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`
                  : "Verification code expired."}
              </p>
            </div>
            <div className="security-notice">
              Your password will only change after successful verification. All
              existing login tokens will then be revoked.
            </div>
            <div className="account-form-actions">
              <button
                type="button"
                className="account-button secondary"
                disabled={loading}
                onClick={cancelVerification}
              >
                Cancel
              </button>
              <button
                type="button"
                className="account-button secondary"
                disabled={loading || resendSeconds > 0}
                onClick={handleResend}
              >
                {resendSeconds ? `Resend in ${resendSeconds}s` : "Resend Code"}
              </button>
              <button
                type="submit"
                className="account-button"
                disabled={loading || seconds === 0 || otp.join("").length !== 6}
              >
                {loading ? "Please wait..." : "Verify & Change Password"}
              </button>
            </div>
          </form>
        ) : (
          <form className="account-form" onSubmit={handleStart}>
            <PasswordInput
              id="current_password"
              label="Current Password"
              value={form.current_password}
              onChange={handleChange}
              placeholder="Enter your current password"
              autoComplete="current-password"
              disabled={loading}
            />
            <PasswordInput
              id="password"
              label="New Password"
              value={form.password}
              onChange={handleChange}
              placeholder="Enter a new password"
              autoComplete="new-password"
              minLength={8}
              maxLength={20}
              showStrength
              requireStrength
              disabled={loading}
            />
            <PasswordInput
              id="password_confirmation"
              label="Confirm New Password"
              value={form.password_confirmation}
              onChange={handleChange}
              placeholder="Re-enter your new password"
              autoComplete="new-password"
              minLength={8}
              maxLength={20}
              disabled={loading}
            />
            <div className="security-notice">
              We will send a verification code to your account email before
              changing your password. Successful verification signs you out of
              all devices.
            </div>
            <div className="account-form-actions">
              <button
                type="submit"
                className="account-button"
                disabled={loading}
              >
                {loading ? "Sending code..." : "Send Verification Code"}
              </button>
            </div>
          </form>
        )}
      </section>
    </div>
  );
}

export default ChangePasswordPage;
