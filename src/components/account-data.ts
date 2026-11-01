"use client";

import { useEffect, useState } from "react";
import type { Order } from "@/lib/catalog";

export type AccountData = {
  identity: { email: string; name: string; role: "customer" };
  orders: Order[];
};

export function useAccountData() {
  const [data, setData] = useState<AccountData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    void fetch("/api/account", { cache: "no-store" })
      .then(async (response) => {
        const result = await response.json() as AccountData & { error?: string };
        if (!response.ok) throw new Error(result.error || "We couldn’t load your account.");
        if (active) setData(result);
      })
      .catch((loadError: unknown) => {
        if (!active) return;
        if (loadError instanceof Error && loadError.message === "Sign in to view your account.") {
          setData(null);
          setError("");
        } else {
          console.error("Could not load customer account data.", loadError);
          setError(loadError instanceof Error ? loadError.message : "We couldn’t load your account.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  return { data, loading, error };
}
