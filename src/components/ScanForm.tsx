"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function ScanForm() {
  const router = useRouter();
  const [locationQuery, setLocationQuery] = useState("Montreal");
  const [lat, setLat] = useState("");
  const [lng, setLng] = useState("");
  const [radiusM, setRadiusM] = useState("1500");
  const [keyword, setKeyword] = useState("");
  const [requireTextOutreach, setRequireTextOutreach] = useState(true);
  const [enableAutomationLeads, setEnableAutomationLeads] = useState(false);
  const [minWebsiteLeadScore, setMinWebsiteLeadScore] = useState("40");
  const [strictMontreal, setStrictMontreal] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function parseList(value: string): string[] {
    return value
      .split(/\r?\n|,/g)
      .map((item) => item.trim())
      .filter(Boolean);
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setIsSubmitting(true);
    setError(null);

    const neighborhoods = parseList(locationQuery);
    const niches = parseList(keyword);

    const payload = {
      locationQuery: locationQuery.trim() || undefined,
      neighborhoods: neighborhoods.length > 1 ? neighborhoods : undefined,
      lat: lat ? Number(lat) : undefined,
      lng: lng ? Number(lng) : undefined,
      radiusM: Number(radiusM),
      keyword: keyword.trim() || undefined,
      niches: niches.length > 1 ? niches : undefined,
      filters: {
        requireTextOutreach,
        enableAutomationLeads,
        minWebsiteLeadScore: Number(minWebsiteLeadScore),
      },
      strictMontreal,
    };

    try {
      const response = await fetch("/api/scans", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data?.error ? JSON.stringify(data.error) : "Scan failed");
        return;
      }
      router.push(`/scans/${data.scan.id}`);
    } catch {
      setError("Scan failed");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form className="space-y-4 rounded-lg border p-4" dir="ltr" onSubmit={handleSubmit}>
      <div className="space-y-2">
        <label className="text-sm font-medium">Location</label>
        <input
          className="w-full rounded border px-3 py-2"
          value={locationQuery}
          onChange={(event) => setLocationQuery(event.target.value)}
          placeholder="Neighborhood or address (comma-separated for multiple)"
        />
        <p className="text-xs text-zinc-500">
          For multiple areas, separate with commas. Example: Westmount, Outremont, Ville Mont-Royal.
        </p>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <div className="space-y-2">
          <label className="text-sm font-medium">Latitude</label>
          <input
            type="number"
            step="any"
            className="w-full rounded border px-3 py-2"
            value={lat}
            onChange={(event) => setLat(event.target.value)}
            placeholder="45.5017"
          />
        </div>
        <div className="space-y-2">
          <label className="text-sm font-medium">Longitude</label>
          <input
            type="number"
            step="any"
            className="w-full rounded border px-3 py-2"
            value={lng}
            onChange={(event) => setLng(event.target.value)}
            placeholder="-73.5673"
          />
        </div>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <div className="space-y-2">
          <label className="text-sm font-medium">Radius (meters)</label>
          <input
            type="number"
            min="1"
            step="1"
            className="w-full rounded border px-3 py-2"
            value={radiusM}
            onChange={(event) => setRadiusM(event.target.value)}
            onFocus={(event) => event.currentTarget.select()}
            onDoubleClick={(event) => event.currentTarget.select()}
          />
        </div>
        <div className="space-y-2">
          <label className="text-sm font-medium">Keyword</label>
          <input
            className="w-full rounded border px-3 py-2"
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
            placeholder="Leave empty for all categories (comma-separated for multiple niches)"
          />
          <p className="text-xs text-zinc-500">
            For multiple niches, separate with commas. Example: barber, hair salon, dental clinic.
          </p>
        </div>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={requireTextOutreach}
            onChange={(event) => setRequireTextOutreach(event.target.checked)}
          />
          Only leads with text contact (email/DM)
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={enableAutomationLeads}
            onChange={(event) => setEnableAutomationLeads(event.target.checked)}
          />
          Include automation leads
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={strictMontreal}
            onChange={(event) => setStrictMontreal(event.target.checked)}
          />
          Strict Montreal only
        </label>
      </div>
      <p className="text-xs text-zinc-500">
        Strong website need and ICP filters are always active.
      </p>
      <div className="space-y-2">
        <label className="text-sm font-medium">Minimum website lead score</label>
        <input
          type="number"
          min="0"
          max="100"
          step="1"
          className="w-full rounded border px-3 py-2 md:w-36"
          value={minWebsiteLeadScore}
          onChange={(event) => setMinWebsiteLeadScore(event.target.value)}
          onFocus={(event) => event.currentTarget.select()}
        />
      </div>
      {error ? <p className="text-sm text-red-600">{error}</p> : null}
      <button
        className="rounded bg-black px-4 py-2 text-sm font-medium text-white"
        disabled={isSubmitting}
        type="submit"
      >
        {isSubmitting ? "Running..." : "Run scan"}
      </button>
    </form>
  );
}
