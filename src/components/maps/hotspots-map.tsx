"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { Checkbox } from "@/components/ui/checkbox";
import { formatSingleLineAddress } from "@/lib/cases/colony-notes";
import { formatPhoneNumber } from "@/lib/phone";
import {
  HOTSPOT_CLINIC_COLOR,
  HOTSPOT_COLONY_LEGEND,
  HOTSPOT_OPEN_CASE_COLOR,
  hotspotColonyMarkerColor,
} from "@/lib/cases/status-marker-colors";
import { getStatusLabel, isHotspotColonyStatus } from "@/lib/cases/statuses";
import type { MapClinic } from "@/lib/hotspots/load-hotspot-clinics";
import type { TrapTeamAreas, TrapTeamZipFeature } from "@/lib/hotspots/trap-team-areas";
import { densityMapCenter } from "@/lib/maps/density-center";
import { HotspotClinicDetailsDialog } from "@/components/maps/hotspot-clinic-details-dialog";
import { HotspotClinicMarker } from "@/components/maps/hotspot-clinic-marker";
import { HotspotsMapViewController } from "@/components/maps/hotspots-map-view-controller";
import { HotspotsUnmappedColonies } from "@/components/maps/hotspots-unmapped-colonies";
import { hasStoredColonyCoords } from "@/lib/cases/colony-address-fields";
import type { HotspotHelpRequest } from "@/lib/hotspots/contact-privacy";
import type { HelpRequest } from "@/lib/types";

const MapContainer = dynamic(
  () => import("react-leaflet").then((mod) => mod.MapContainer),
  { ssr: false }
);
const TileLayer = dynamic(
  () => import("react-leaflet").then((mod) => mod.TileLayer),
  { ssr: false }
);
const CircleMarker = dynamic(
  () => import("react-leaflet").then((mod) => mod.CircleMarker),
  { ssr: false }
);
const Popup = dynamic(
  () => import("react-leaflet").then((mod) => mod.Popup),
  { ssr: false }
);
const GeoJSON = dynamic(
  () => import("react-leaflet").then((mod) => mod.GeoJSON),
  { ssr: false }
);

export interface MapFeeder {
  id: string;
  case_number: string;
  feeder_name: string | null;
  feeder_phone: string | null;
  feeder_email: string | null;
  feeder_street: string | null;
  feeder_city: string | null;
  feeder_state: string | null;
  feeder_zip: string | null;
  feeder_county: string | null;
  feeder_lat: number;
  feeder_lng: number;
  claimed_by_email?: string | null;
  contact_email?: string | null;
  /** False when contact details are hidden for restricted viewers. */
  detailsVisible?: boolean;
}

type MapLayer = "colonies" | "feeders" | "clinics" | "trapTeams";

const TRAP_TEAM_TOGGLE_COLOR = "#6d28d9";

function escapePopupText(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

const LAYER_COLORS: Record<Exclude<MapLayer, "colonies" | "clinics" | "trapTeams">, string> = {
  feeders: "#d97706",
};

function colonyAddress(hr: HelpRequest): string {
  return (
    formatSingleLineAddress([
      hr.colony_address,
      hr.colony_city,
      hr.colony_state,
      hr.colony_zip,
      hr.colony_county,
    ]) ?? "Address not available"
  );
}

function feederAddress(feeder: MapFeeder): string {
  return (
    formatSingleLineAddress([
      feeder.feeder_street,
      feeder.feeder_city,
      feeder.feeder_state,
      feeder.feeder_zip,
      feeder.feeder_county,
    ]) ?? "Address not available"
  );
}

interface HotspotsMapProps {
  helpRequests: HotspotHelpRequest[];
  feeders: MapFeeder[];
  clinics?: MapClinic[];
  defaultLayers?: Partial<Record<MapLayer, boolean>>;
  coloniesLoading?: boolean;
  canEditColonyAddress?: boolean;
  onHelpRequestUpdated?: (updated: HelpRequest) => void;
}

export function HotspotsMap({
  helpRequests,
  feeders,
  clinics = [],
  defaultLayers,
  coloniesLoading = false,
  canEditColonyAddress = false,
  onHelpRequestUpdated,
}: HotspotsMapProps) {
  const [mounted, setMounted] = useState(false);
  const [layers, setLayers] = useState<Record<MapLayer, boolean>>({
    colonies: defaultLayers?.colonies ?? true,
    feeders: defaultLayers?.feeders ?? false,
    clinics: defaultLayers?.clinics ?? clinics.length > 0,
    trapTeams: defaultLayers?.trapTeams ?? false,
  });
  const [detailsClinicId, setDetailsClinicId] = useState<string | null>(null);
  const [trapTeamAreas, setTrapTeamAreas] = useState<TrapTeamAreas | null>(null);
  const [trapTeamsLoading, setTrapTeamsLoading] = useState(false);
  const [trapTeamsError, setTrapTeamsError] = useState<string | null>(null);
  const clinicsLayerInitialized = useRef(clinics.length > 0);

  useEffect(() => {
    setMounted(true);
    import("leaflet/dist/leaflet.css");
  }, []);

  const coloniesWithCoords = useMemo(
    () =>
      helpRequests.filter(
        (hr) => hasStoredColonyCoords(hr) && isHotspotColonyStatus(hr.status)
      ),
    [helpRequests]
  );

  const unmappedColonyCount = useMemo(
    () =>
      helpRequests.filter(
        (hr) => isHotspotColonyStatus(hr.status) && !hasStoredColonyCoords(hr)
      ).length,
    [helpRequests]
  );

  useEffect(() => {
    if (clinicsLayerInitialized.current || clinics.length === 0) return;
    clinicsLayerInitialized.current = true;
    setLayers((current) => (current.clinics ? current : { ...current, clinics: true }));
  }, [clinics.length]);

  useEffect(() => {
    if (!layers.trapTeams || trapTeamAreas) return;
    let cancelled = false;
    setTrapTeamsLoading(true);
    setTrapTeamsError(null);

    void fetch("/api/hotspots/trap-teams")
      .then(async (response) => {
        const payload = (await response.json().catch(() => null)) as
          | (Partial<TrapTeamAreas> & { error?: string | null })
          | null;
        if (!response.ok) {
          throw new Error(payload?.error || "Could not load trap teams");
        }
        return {
          teams: payload?.teams ?? [],
          features: payload?.features ?? [],
          error: payload?.error ?? null,
        } satisfies TrapTeamAreas;
      })
      .then((areas) => {
        if (cancelled) return;
        setTrapTeamAreas(areas);
        if (areas.error) setTrapTeamsError(areas.error);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setTrapTeamsError(error instanceof Error ? error.message : "Could not load trap teams");
      })
      .finally(() => {
        if (!cancelled) setTrapTeamsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [layers.trapTeams, trapTeamAreas]);

  const allPoints = useMemo(() => {
    const points: [number, number][] = [];
    if (layers.colonies) {
      coloniesWithCoords.forEach((hr) => points.push([hr.colony_lat!, hr.colony_lng!]));
    }
    if (layers.feeders) {
      feeders.forEach((f) => points.push([f.feeder_lat, f.feeder_lng]));
    }
    if (layers.clinics) {
      clinics.forEach((clinic) => points.push([clinic.clinic_lat, clinic.clinic_lng]));
    }
    return points;
  }, [coloniesWithCoords, feeders, clinics, layers]);

  const center: [number, number] =
    allPoints.length > 0 ? densityMapCenter(allPoints) : [35.7796, -78.6382];

  const visibleTrapTeamZips = layers.trapTeams ? (trapTeamAreas?.features.length ?? 0) : 0;
  const visibleCount =
    (layers.colonies ? coloniesWithCoords.length : 0) +
    (layers.feeders ? feeders.length : 0) +
    (layers.clinics ? clinics.length : 0);

  function toggleLayer(layer: MapLayer) {
    setLayers((current) => ({ ...current, [layer]: !current[layer] }));
  }

  if (!mounted) {
    return <div className="h-[400px] sm:h-[500px] lg:h-[600px] bg-muted rounded-lg animate-pulse" />;
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex flex-wrap gap-4">
          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <Checkbox
              checked={layers.colonies}
              onCheckedChange={() => toggleLayer("colonies")}
            />
            <span
              className="inline-block h-3 w-3 rounded-full"
              style={{ backgroundColor: HOTSPOT_OPEN_CASE_COLOR }}
            />
            Colonies ({coloniesWithCoords.length}
            {unmappedColonyCount > 0 ? ` mapped · ${unmappedColonyCount} unmapped` : ""})
          </label>
          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <Checkbox
              checked={layers.feeders}
              onCheckedChange={() => toggleLayer("feeders")}
            />
            <span
              className="inline-block h-3 w-3 rounded-full"
              style={{ backgroundColor: LAYER_COLORS.feeders }}
            />
            Colony feeders ({feeders.length})
          </label>
          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <Checkbox
              checked={layers.clinics}
              onCheckedChange={() => toggleLayer("clinics")}
            />
            <span
              className="inline-flex h-3.5 w-3.5 items-center justify-center rounded-full text-[9px] font-bold leading-none text-white"
              style={{ backgroundColor: HOTSPOT_CLINIC_COLOR }}
              aria-hidden
            >
              +
            </span>
            Clinics ({clinics.length})
          </label>
          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <Checkbox
              checked={layers.trapTeams}
              onCheckedChange={() => toggleLayer("trapTeams")}
            />
            <span
              className="inline-block h-3 w-3 rounded-sm border border-black/10"
              style={{ backgroundColor: TRAP_TEAM_TOGGLE_COLOR }}
            />
            Trap teams
            {trapTeamAreas ? ` (${trapTeamAreas.teams.length})` : ""}
            {trapTeamsLoading && layers.trapTeams ? " · loading…" : ""}
          </label>
        </div>
        <p className="text-xs text-muted-foreground sm:text-right">
          {visibleCount} location{visibleCount === 1 ? "" : "s"} on map
          {coloniesLoading ? " · refreshing colonies" : ""}
        </p>
      </div>

      {layers.colonies && (
        <div className="flex flex-wrap gap-x-3 gap-y-1.5">
          {HOTSPOT_COLONY_LEGEND.map((entry) => (
            <div key={entry.label} className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <span
                className="h-3 w-3 shrink-0 rounded-full border border-black/10"
                style={{ backgroundColor: entry.color }}
              />
              {entry.label}
            </div>
          ))}
        </div>
      )}

      {layers.trapTeams && (
        <div className="space-y-1.5">
          <div className="flex flex-wrap gap-x-3 gap-y-1.5">
            {(trapTeamAreas?.teams ?? []).map((team) => (
              <div key={team.id} className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <span
                  className="h-3 w-3 shrink-0 rounded-sm border border-black/10"
                  style={{ backgroundColor: team.color }}
                />
                {team.name} ({team.zipCodes.length} ZIP{team.zipCodes.length === 1 ? "" : "s"})
                {team.unmappedZipCodes.length > 0
                  ? ` · ${team.unmappedZipCodes.join(", ")} not drawn`
                  : ""}
              </div>
            ))}
          </div>
          {trapTeamsError && <p className="text-xs text-destructive">{trapTeamsError}</p>}
          {!trapTeamsLoading && trapTeamAreas && trapTeamAreas.teams.length === 0 && (
            <p className="text-xs text-muted-foreground">
              No trap team ZIP areas yet. Add ZIP codes under Admin settings, Trap teams.
            </p>
          )}
        </div>
      )}

      {layers.colonies && unmappedColonyCount > 0 && (
        <HotspotsUnmappedColonies
          helpRequests={helpRequests}
          canEdit={canEditColonyAddress}
          onHelpRequestUpdated={(updated) => onHelpRequestUpdated?.(updated)}
        />
      )}

      <div className="relative isolate z-0 h-[400px] sm:h-[500px] lg:h-[600px] rounded-lg overflow-hidden border [&_.leaflet-container]:z-0">
        <MapContainer center={center} zoom={10} className="h-full w-full">
          <HotspotsMapViewController points={allPoints} />
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          {layers.trapTeams && trapTeamAreas && trapTeamAreas.features.length > 0 && (
            <GeoJSON
              key={trapTeamAreas.features.map((feature) => feature.properties.zip).join(",")}
              data={
                {
                  type: "FeatureCollection",
                  features: trapTeamAreas.features,
                } as GeoJSON.FeatureCollection
              }
              style={(feature) => {
                const color =
                  (feature?.properties as TrapTeamZipFeature["properties"] | undefined)?.color ??
                  TRAP_TEAM_TOGGLE_COLOR;
                return {
                  color,
                  fillColor: color,
                  fillOpacity: 0.28,
                  weight: 1.5,
                };
              }}
              onEachFeature={(feature, layer) => {
                const properties = feature.properties as TrapTeamZipFeature["properties"] | null;
                const name = escapePopupText(properties?.teamName ?? "Trap team");
                const zip = escapePopupText(properties?.zip ?? "");
                layer.bindPopup(`<strong>${name}</strong><br/>ZIP ${zip}`);
              }}
            />
          )}
          {layers.colonies &&
            coloniesWithCoords.map((hr) => (
              <CircleMarker
                key={`colony-${hr.id}`}
                center={[hr.colony_lat!, hr.colony_lng!]}
                radius={9}
                pathOptions={{
                  color: hotspotColonyMarkerColor(hr.status),
                  fillColor: hotspotColonyMarkerColor(hr.status),
                  fillOpacity: 0.85,
                  weight: 2,
                }}
              >
                <Popup>
                  <div className="space-y-1.5 text-sm max-w-[min(280px,70vw)] w-full">
                    <p className="font-semibold">{hr.case_number}</p>
                    <p className="text-muted-foreground">
                      {hr.details_visible === false
                        ? formatSingleLineAddress([
                            hr.colony_city,
                            hr.colony_state,
                            hr.colony_zip,
                            hr.colony_county,
                          ]) ?? "Location on map"
                        : colonyAddress(hr)}
                    </p>
                    <p>
                      <span className="text-muted-foreground">Trap team:</span>{" "}
                      {hr.assigned_team_name?.trim() || "Unassigned"}
                    </p>
                    <p>
                      <span className="text-muted-foreground">Status:</span>{" "}
                      {getStatusLabel(hr.status)}
                    </p>
                    {hr.details_visible === false ? (
                      <p className="text-xs text-muted-foreground">
                        Contact details hidden — this case is not assigned to you.
                      </p>
                    ) : (
                      <a
                        href={`/case/${hr.id}`}
                        className="inline-block text-primary underline font-medium"
                      >
                        View full case
                      </a>
                    )}
                  </div>
                </Popup>
              </CircleMarker>
            ))}
          {layers.feeders &&
            feeders.map((feeder) => (
              <CircleMarker
                key={`feeder-${feeder.id}`}
                center={[feeder.feeder_lat, feeder.feeder_lng]}
                radius={8}
                pathOptions={{
                  color: LAYER_COLORS.feeders,
                  fillColor: LAYER_COLORS.feeders,
                  fillOpacity: 0.9,
                  weight: 2,
                }}
              >
                <Popup>
                  <div className="space-y-1.5 text-sm max-w-[min(280px,70vw)] w-full">
                    <p className="font-semibold">
                      {feeder.detailsVisible === false
                        ? "Colony feeder"
                        : feeder.feeder_name ?? "Colony feeder"}
                    </p>
                    <p className="text-muted-foreground">
                      {feeder.detailsVisible === false
                        ? formatSingleLineAddress([
                            feeder.feeder_city,
                            feeder.feeder_state,
                            feeder.feeder_zip,
                            feeder.feeder_county,
                          ]) ?? "Location on map"
                        : feederAddress(feeder)}
                    </p>
                    {feeder.detailsVisible !== false && feeder.feeder_phone && (
                      <p>
                        <span className="text-muted-foreground">Phone:</span>{" "}
                        {formatPhoneNumber(feeder.feeder_phone)}
                      </p>
                    )}
                    {feeder.detailsVisible !== false && feeder.feeder_email && (
                      <p>
                        <span className="text-muted-foreground">Email:</span> {feeder.feeder_email}
                      </p>
                    )}
                    <p>
                      <span className="text-muted-foreground">Case:</span> {feeder.case_number}
                    </p>
                    {feeder.detailsVisible === false ? (
                      <p className="text-xs text-muted-foreground">
                        Contact details hidden — this case is not assigned to you.
                      </p>
                    ) : (
                      <a
                        href={`/case/${feeder.id}`}
                        className="inline-block text-primary underline font-medium"
                      >
                        View case
                      </a>
                    )}
                  </div>
                </Popup>
              </CircleMarker>
            ))}
          {layers.clinics &&
            clinics.map((clinic) => (
              <HotspotClinicMarker
                key={`clinic-${clinic.id}`}
                clinic={clinic}
                onViewDetails={setDetailsClinicId}
              />
            ))}
        </MapContainer>
      </div>

      <HotspotClinicDetailsDialog
        clinicId={detailsClinicId}
        open={detailsClinicId !== null}
        onOpenChange={(open) => {
          if (!open) setDetailsClinicId(null);
        }}
      />

      {visibleCount === 0 && visibleTrapTeamZips === 0 && !trapTeamsLoading && (
        <p className="text-sm text-muted-foreground text-center">
          No locations to show. Turn on a map layer above, or add addresses with coordinates for colonies,
          colony feeder contacts, or partner clinics.
        </p>
      )}
    </div>
  );
}
