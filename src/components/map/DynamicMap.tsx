"use client";

import dynamic from "next/dynamic";
import type { MapMarker } from "./RoadRescueMap";

const RoadRescueMap = dynamic(() => import("./RoadRescueMap"), {
  ssr: false,
  loading: () => (
    <div className="h-72 w-full rounded-xl border border-slate-200 bg-slate-100 flex items-center justify-center text-xs text-slate-500">
      Loading OpenStreetMap...
    </div>
  ),
});

export type { MapMarker };
export { RoadRescueMap as DynamicMap };
