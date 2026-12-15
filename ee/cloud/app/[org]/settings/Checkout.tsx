"use client";

import { useState, type FormEvent } from "react";

export function Checkout({ org }: { org: string }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function checkout(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const seats = Number(new FormData(event.currentTarget).get("seats"));
    setPending(true);
    setError("");
    try {
      const response = await fetch("/v1/billing/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-CleanTake-Org": org },
        body: JSON.stringify({ seats }),
      });
      const session = await response.json();
      if (!response.ok || !session.url) throw new Error();
      window.location.assign(session.url);
    } catch {
      setError("Could not open Stripe Checkout. Reload Settings and try again.");
      setPending(false);
    }
  }

  return <form onSubmit={checkout}>
    <p>Enter your promotion code at Stripe Checkout. A card is required even if you owe $0 today. Your subscription renews at the regular seat price when the discount ends.</p>
    <label>Seats <input name="seats" type="number" min="1" defaultValue="1" required /></label>{" "}
    <button className="primary" disabled={pending}>{pending ? "Opening Stripe…" : "Continue to Stripe Checkout"}</button>
    {error && <p role="alert">{error}</p>}
  </form>;
}
