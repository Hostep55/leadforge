"use client";

import Link from "next/link";
import { useState } from "react";

type Scan = {
  id: string;
  locationQuery: string | null;
  lat: number;
  lng: number;
  status: string;
  radiusM: number;
  keyword: string | null;
  typesJson?: unknown;
};

export function ScanList({ scans }: { scans: Scan[] }) {
  const [rerunning, setRerunning] = useState<string | null>(null);

  const getKeywordLabel = (scan: Scan): string => {
    if (scan.keyword) return scan.keyword;
    if (scan.typesJson && typeof scan.typesJson === "object" && !Array.isArray(scan.typesJson)) {
      const config = scan.typesJson as { niches?: unknown };
      if (Array.isArray(config.niches) && config.niches.length > 0) {
        const niches = config.niches
          .map((value) => String(value).trim())
          .filter(Boolean);
        if (niches.length > 0) {
          return niches.join(", ");
        }
      }
    }
    return "All categories";
  };

  const handleRerun = async (scan: Scan) => {
    setRerunning(scan.id);
    
    try {
      const config =
        scan.typesJson && typeof scan.typesJson === "object" && !Array.isArray(scan.typesJson)
          ? (scan.typesJson as { neighborhoods?: unknown; niches?: unknown; types?: unknown })
          : null;
      const neighborhoods = Array.isArray(config?.neighborhoods)
        ? config!.neighborhoods.map((value) => String(value).trim()).filter(Boolean)
        : undefined;
      const niches = Array.isArray(config?.niches)
        ? config!.niches.map((value) => String(value).trim()).filter(Boolean)
        : undefined;
      const types = Array.isArray(config?.types)
        ? config!.types.map((value) => String(value).trim()).filter(Boolean)
        : undefined;
      const filters = config?.filters && typeof config.filters === "object"
        ? config.filters
        : undefined;

      const payload = {
        locationQuery: scan.locationQuery || undefined,
        neighborhoods: neighborhoods && neighborhoods.length > 0 ? neighborhoods : undefined,
        lat: scan.locationQuery ? undefined : scan.lat,
        lng: scan.locationQuery ? undefined : scan.lng,
        radiusM: scan.radiusM,
        keyword: scan.keyword || undefined,
        niches: niches && niches.length > 0 ? niches : undefined,
        types: types && types.length > 0 ? types : undefined,
        filters,
        strictMontreal: false,
      };

      const response = await fetch("/api/scans", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await response.json();
      
      if (response.ok) {
        window.location.href = `/scans/${data.scan.id}`;
      } else {
        console.error("Failed to create scan:", data);
        alert("Error creating scan: " + (data?.error || "Unknown error"));
        setRerunning(null);
      }
    } catch (error) {
      console.error("Error creating scan:", error);
      alert("Error creating scan");
      setRerunning(null);
    }
  };

  return (
    <ul className="space-y-2">
      {scans.map((scan) => (
        <li
          key={scan.id}
          className="flex items-center justify-between rounded border bg-white px-4 py-3"
        >
          <div className="flex-1">
            <p className="font-medium">
              {scan.locationQuery || `${scan.lat}, ${scan.lng}`}
            </p>
            <p className="text-xs text-zinc-500">
              {scan.status} · {scan.radiusM}m ·{" "}
              {getKeywordLabel(scan)}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => handleRerun(scan)}
              disabled={rerunning === scan.id}
              className="text-sm font-medium text-blue-600 hover:text-blue-700 disabled:text-zinc-400 disabled:cursor-not-allowed transition-colors"
            >
              {rerunning === scan.id ? "Running..." : "Rerun"}
            </button>
            <Link
              className="text-sm font-medium text-zinc-900 hover:text-zinc-700 transition-colors"
              href={`/scans/${scan.id}`}
            >
              Open
            </Link>
          </div>
        </li>
      ))}
      {scans.length === 0 ? (
        <li className="rounded border bg-white px-4 py-3 text-sm text-zinc-500">
          No scans yet.
        </li>
      ) : null}
    </ul>
  );
}
