"use client";

import { useState } from "react";

interface LocationValue {
  city: string;
  address: string;
}

interface LocationPickerProps {
  value: LocationValue;
  onChange: (next: LocationValue) => void;
}

const LOCATION_TREE: Record<
  string,
  Record<string, Record<string, string[]>>
> = {
  India: {
    Karnataka: {
      "Bengaluru Urban": ["Bengaluru"],
    },
    Maharashtra: {
      "Mumbai Suburban": ["Mumbai"],
      Pune: ["Pune"],
    },
    Delhi: {
      "New Delhi": ["Delhi"],
      "Central Delhi": ["Delhi"],
    },
    Telangana: {
      Hyderabad: ["Hyderabad"],
    },
    "Tamil Nadu": {
      Chennai: ["Chennai"],
    },
  },
};

const SUPPORTED_CITIES = [
  "Bengaluru",
  "Mumbai",
  "Delhi",
  "Hyderabad",
  "Pune",
  "Chennai",
];

function inferStateAndDistrict(city: string): {
  state: string;
  district: string;
} {
  for (const [state, districts] of Object.entries(LOCATION_TREE.India!)) {
    for (const [district, cities] of Object.entries(districts)) {
      if (cities.includes(city)) return { state, district };
    }
  }
  return { state: "Karnataka", district: "Bengaluru Urban" };
}

function mapToSupportedCity(
  district: string,
  state: string,
  area: string
): string | null {
  const hay = `${area} ${district} ${state}`.toLowerCase();
  if (hay.includes("bengaluru") || hay.includes("bangalore")) return "Bengaluru";
  if (hay.includes("mumbai") || hay.includes("thane") || hay.includes("navi mumbai"))
    return "Mumbai";
  if (hay.includes("pune")) return "Pune";
  if (hay.includes("delhi") || hay.includes("new delhi")) return "Delhi";
  if (hay.includes("hyderabad")) return "Hyderabad";
  if (hay.includes("chennai")) return "Chennai";
  return null;
}

export default function LocationPicker({ value, onChange }: LocationPickerProps) {
  const initial = inferStateAndDistrict(value.city);
  const [country, setCountry] = useState("India");
  const [state, setState] = useState(initial.state);
  const [district, setDistrict] = useState(initial.district);
  const [pincode, setPincode] = useState("");
  const [pinLoading, setPinLoading] = useState(false);
  const [pinStatus, setPinStatus] = useState<string | null>(null);

  const states = Object.keys(LOCATION_TREE[country] ?? {});
  const districts = Object.keys(LOCATION_TREE[country]?.[state] ?? {});
  const cities = LOCATION_TREE[country]?.[state]?.[district] ?? SUPPORTED_CITIES;

  async function lookupPincode() {
    const clean = pincode.replace(/\D/g, "").slice(0, 6);
    if (clean.length !== 6) {
      setPinStatus("Enter a valid 6-digit Indian pincode.");
      return;
    }
    setPinLoading(true);
    setPinStatus(null);
    try {
      const res = await fetch(`https://api.postalpincode.in/pincode/${clean}`);
      const data = (await res.json()) as Array<{
        Status: string;
        PostOffice?: Array<{
          Name: string;
          District: string;
          State: string;
          Country: string;
        }>;
      }>;
      const po = data?.[0]?.PostOffice?.[0];
      if (!po || data[0]?.Status !== "Success") {
        setPinStatus("Pincode not found.");
        return;
      }

      const matched = mapToSupportedCity(po.District, po.State, po.Name);
      setCountry("India");
      if (matched) {
        const inferred = inferStateAndDistrict(matched);
        setState(inferred.state);
        setDistrict(inferred.district);
        onChange({
          city: matched,
          address: `${po.Name}, ${po.District}, ${po.State} - ${clean}`,
        });
        setPinStatus(`Detected: ${po.Name}, ${po.District}, ${po.State} (Twiggy city: ${matched})`);
      } else {
        onChange({
          city: value.city,
          address: `${po.Name}, ${po.District}, ${po.State} - ${clean}`,
        });
        setPinStatus(
          `Found ${po.Name}, ${po.District}, ${po.State}. Delivery is currently active in the 6 metro cities; kept ${value.city}.`
        );
      }
    } catch {
      setPinStatus("Could not fetch pincode right now. Use dropdowns below.");
    } finally {
      setPinLoading(false);
    }
  }

  return (
    <div className="space-y-3 rounded-xl border border-stone-200 bg-stone-50/70 p-3.5">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium text-stone-800">Location</span>
        <span className="text-[11px] text-stone-500">Pincode or Country → City</span>
      </div>

      {/* Pincode fetch */}
      <div className="flex gap-2">
        <input
          type="text"
          inputMode="numeric"
          maxLength={6}
          placeholder="Enter 6-digit pincode (e.g. 560001)"
          value={pincode}
          onChange={(e) => setPincode(e.target.value.replace(/\D/g, "").slice(0, 6))}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              lookupPincode();
            }
          }}
          className="flex-1 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
        />
        <button
          type="button"
          onClick={lookupPincode}
          disabled={pinLoading}
          className="px-3.5 py-1.5 rounded-lg bg-stone-800 text-white text-xs font-semibold hover:bg-stone-900 disabled:opacity-50"
        >
          {pinLoading ? "Fetching..." : "Fetch"}
        </button>
      </div>
      {pinStatus && (
        <p className="text-xs text-orange-800 bg-orange-50 border border-orange-200 rounded-md px-2.5 py-1.5">
          {pinStatus}
        </p>
      )}

      {/* Cascading Country -> State -> District -> City */}
      <div className="grid grid-cols-2 gap-2.5">
        <div>
          <label className="block text-xs font-medium text-stone-600 mb-1">
            Country
          </label>
          <select
            value={country}
            onChange={(e) => setCountry(e.target.value)}
            className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-sm"
          >
            {Object.keys(LOCATION_TREE).map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-stone-600 mb-1">
            State
          </label>
          <select
            value={state}
            onChange={(e) => {
              const nextState = e.target.value;
              setState(nextState);
              const nextDist = Object.keys(LOCATION_TREE[country]?.[nextState] ?? {})[0] ?? "";
              setDistrict(nextDist);
              const nextCity =
                LOCATION_TREE[country]?.[nextState]?.[nextDist]?.[0] ?? value.city;
              onChange({ ...value, city: nextCity });
            }}
            className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-sm"
          >
            {states.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-stone-600 mb-1">
            District
          </label>
          <select
            value={district}
            onChange={(e) => {
              const nextDist = e.target.value;
              setDistrict(nextDist);
              const nextCity =
                LOCATION_TREE[country]?.[state]?.[nextDist]?.[0] ?? value.city;
              onChange({ ...value, city: nextCity });
            }}
            className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-sm"
          >
            {districts.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-stone-600 mb-1">
            City
          </label>
          <select
            value={value.city}
            onChange={(e) => onChange({ ...value, city: e.target.value })}
            className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-sm"
          >
            {cities.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <label className="block text-xs font-medium text-stone-600 mb-1">
          Delivery Address
        </label>
        <input
          required
          value={value.address}
          onChange={(e) => onChange({ ...value, address: e.target.value })}
          className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
        />
      </div>
    </div>
  );
}
