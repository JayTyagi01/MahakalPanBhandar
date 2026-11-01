"use client";

import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { refreshWishlist, useStorefront } from "@/components/storefront";
import { Icon } from "@/components/ui-icon";

export default function SignInPage() {
  const router = useRouter();
  const { refreshCustomer } = useStorefront();
  const verifying = useRef(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [codeSent, setCodeSent] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function requestCode(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSaving(true);
    try {
      const response = await fetch("/api/auth/request-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, name, role: "customer", purpose: "login" }),
      });
      const data = await response.json() as { error?: string };
      if (!response.ok) throw new Error(data.error || "We couldn’t send your verification code.");
      setCodeSent(true);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "We couldn’t send your verification code.");
    } finally {
      setSaving(false);
    }
  }

  async function verifyCode(value: string) {
    if (verifying.current || !/^\d{6}$/.test(value)) return;
    verifying.current = true;
    setError("");
    setSaving(true);
    try {
      const response = await fetch("/api/auth/verify-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, code: value, role: "customer", purpose: "login" }),
      });
      const data = await response.json() as { error?: string };
      if (!response.ok) throw new Error(data.error || "That code could not be verified.");
      await refreshCustomer();
      refreshWishlist();
      router.push("/account");
    } catch (verifyError) {
      setError(verifyError instanceof Error ? verifyError.message : "That code could not be verified.");
    } finally {
      verifying.current = false;
      setSaving(false);
    }
  }

  function submit(event: React.FormEvent<HTMLFormElement>) {
    if (codeSent) {
      event.preventDefault();
      void verifyCode(code);
      return;
    }
    void requestCode(event);
  }

  function useDifferentEmail() {
    setCodeSent(false);
    setCode("");
    setError("");
  }

  return (
    <div className="signin-page content-width">
      <aside className="signin-visual">
        <span className="signin-brand"><Image src="/assets/brand-identity.png" alt="Mahakal Pan Bhandar" width={148} height={39} /></span>
        <span className="eyebrow eyebrow--light">A little place for you</span>
        <h1>Good things<br />find their way<br /><em>back home.</em></h1>
        <p>Keep your orders, thoughtful favourites and delivery updates close by.</p>
        <div className="signin-benefits">
          <span><Icon name="package" size={16} /> Order updates</span>
          <span><Icon name="heart" size={16} /> Saved favourites</span>
          <span><Icon name="shield" size={16} /> Private &amp; passwordless</span>
        </div>
        <Icon name="sparkles" size={190} className="signin-ornament" />
      </aside>

      <section className="signin-card" aria-labelledby="signin-title">
        <span className="signin-card-icon"><Icon name={codeSent ? "mail" : "user"} size={21} /></span>
        <span className="eyebrow">{codeSent ? "One quick check" : "Welcome to the family"}</span>
        <h2 id="signin-title">{codeSent ? "Check your inbox." : "Sign in or join us."}</h2>
        <p>{codeSent
          ? <>We sent a one-time code to <strong className="signin-email">{email}</strong>. It expires in 10 minutes.</>
          : "Use your email to sign in or create your account. No password to remember."}</p>

        <form onSubmit={submit}>
          {!codeSent ? (
            <>
              <label className="signin-field">Email address
                <span className="signin-input-wrap"><Icon name="mail" size={17} /><input required type="email" maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" placeholder="you@example.com" /></span>
              </label>
              <label className="signin-field">Your name <span className="signin-optional">Optional for returning customers</span>
                <span className="signin-input-wrap"><Icon name="user" size={17} /><input maxLength={100} value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" placeholder="What should we call you?" /></span>
              </label>
              <div className="signin-inline-note"><Icon name="shield" size={17} /><p>New here? We’ll create your account after you verify your email.</p></div>
            </>
          ) : (
            <label className="signin-field signin-code-field">Six-digit email code
              <input required autoFocus inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={code} onChange={(event) => {
                const nextCode = event.target.value.replace(/\D/g, "").slice(0, 6);
                setCode(nextCode);
                if (nextCode.length === 6) void verifyCode(nextCode);
              }} autoComplete="one-time-code" placeholder="000000" aria-describedby="signin-code-hint" />
              <span id="signin-code-hint" className="signin-code-hint">Enter the code from your email. We’ll sign you in automatically.</span>
            </label>
          )}
          {error && <p className="form-error" role="alert">{error}</p>}
          <button type="submit" className="button button--wine checkout-submit signin-submit" disabled={saving}>
            {saving ? (codeSent ? "Signing you in…" : "Sending your code…") : codeSent ? "Verify and continue" : "Email me a sign-in code"}
            <Icon name="arrowUpRight" size={17} />
          </button>
        </form>

        {codeSent && <button className="signin-change-email" type="button" onClick={useDifferentEmail}><Icon name="arrowLeft" size={15} /> Use a different email</button>}
        <div className="signin-reassurance"><Icon name="lock" size={16} /><p>Your code is one-time, securely stored and expires after 10 minutes. We’ll never email you a reusable password.</p></div>
        <span className="signin-help">Need a hand? <Link href="/contact">We’re right here <Icon name="arrowUpRight" size={13} /></Link></span>
      </section>
    </div>
  );
}
