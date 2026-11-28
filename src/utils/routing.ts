export interface LatLngPoint {
  lat: number;
  lng: number;
  label?: string;
  plusCode?: string;
}

export type ManeuverKind =
  | 'depart'
  | 'left'
  | 'right'
  | 'straight'
  | 'roundabout'
  | 'uturn'
  | 'arrive';

export interface RouteStep {
  instruction: string;
  streetName: string;
  distanceMeters: number;
  durationSeconds: number;
  maneuverKind: ManeuverKind;
  location: [number, number]; // [lat, lng]
}

export interface ComputedRoute {
  origin: LatLngPoint;
  destination: LatLngPoint;
  distanceMeters: number;
  durationSeconds: number;
  geometry: GeoJSON.LineString;
  steps: RouteStep[];
  isFallbackStraightLine?: boolean;
}

export function formatDistance(meters: number): string {
  const m = Math.max(0, Number(meters) || 0);
  if (m < 1000) {
    return `${Math.round(m)} m`;
  }
  return `${(m / 1000).toFixed(1)} km`;
}

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Number(seconds) || 0);
  if (s < 60) {
    return `${Math.max(1, Math.round(s))} sec`;
  }
  const mins = Math.round(s / 60);
  if (mins < 60) {
    return `${mins} min`;
  }
  const hours = Math.floor(mins / 60);
  const remMins = mins % 60;
  return remMins > 0 ? `${hours}h ${remMins}m` : `${hours}h`;
}

export function haversineDistanceMeters(a: LatLngPoint, b: LatLngPoint): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export function computeBearingDegrees(from: LatLngPoint, to: LatLngPoint): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const toDeg = (rad: number) => (rad * 180) / Math.PI;
  const lat1 = toRad(from.lat);
  const lat2 = toRad(to.lat);
  const dLng = toRad(to.lng - from.lng);

  const y = Math.sin(dLng) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  const raw = toDeg(Math.atan2(y, x));
  return ((raw % 360) + 360) % 360;
}

export function formatCardinalHeading(deg: number): string {
  const normalized = ((deg % 360) + 360) % 360;
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const idx = Math.round(normalized / 45) % 8;
  return `${dirs[idx]} ${Math.round(normalized)}°`;
}

export interface RouteProjection {
  closestPoint: [number, number]; // [lat, lng]
  segmentIndex: number;
  distanceFromRouteMeters: number;
  coveredCoordinates: [number, number][]; // [lat, lng][]
  remainingCoordinates: [number, number][]; // [lat, lng][]
}

/**
 * Projects a GPS point onto a GeoJSON LineString route to compute:
 * - perpendicular distance off-route (in meters) for deviation/shortcut detection
 * - coveredCoordinates [lat, lng][] behind the user (to render in light blue)
 * - remainingCoordinates [lat, lng][] ahead of the user (to render in normal route color)
 */
export function projectPointOntoRoute(
  point: LatLngPoint,
  geometry: GeoJSON.LineString
): RouteProjection | null {
  const coords = geometry?.coordinates;
  if (!Array.isArray(coords) || coords.length === 0) return null;

  if (coords.length === 1) {
    const only: [number, number] = [coords[0][1], coords[0][0]];
    return {
      closestPoint: only,
      segmentIndex: 0,
      distanceFromRouteMeters: haversineDistanceMeters(point, { lat: only[0], lng: only[1] }),
      coveredCoordinates: [only],
      remainingCoordinates: [only]
    };
  }

  const cosLat = Math.max(0.1, Math.cos((point.lat * Math.PI) / 180));
  const metersPerDegLat = 111320;
  const metersPerDegLng = 111320 * cosLat;

  let bestDist = Infinity;
  let bestSegIdx = 0;
  let bestClosest: [number, number] = [coords[0][1], coords[0][0]];

  for (let i = 0; i < coords.length - 1; i++) {
    const aLat = coords[i][1];
    const aLng = coords[i][0];
    const bLat = coords[i + 1][1];
    const bLng = coords[i + 1][0];

    const ax = (aLng - point.lng) * metersPerDegLng;
    const ay = (aLat - point.lat) * metersPerDegLat;
    const bx = (bLng - point.lng) * metersPerDegLng;
    const by = (bLat - point.lat) * metersPerDegLat;

    const dx = bx - ax;
    const dy = by - ay;
    const lenSq = dx * dx + dy * dy;

    let t = 0;
    if (lenSq > 1e-9) {
      t = (-(ax * dx + ay * dy)) / lenSq;
      if (t < 0) t = 0;
      else if (t > 1) t = 1;
    }

    const projLat = aLat + t * (bLat - aLat);
    const projLng = aLng + t * (bLng - aLng);
    const dist = haversineDistanceMeters(point, { lat: projLat, lng: projLng });

    if (dist < bestDist) {
      bestDist = dist;
      bestSegIdx = i;
      bestClosest = [projLat, projLng];
    }
  }

  const coveredCoordinates: [number, number][] = [];
  for (let i = 0; i <= bestSegIdx; i++) {
    coveredCoordinates.push([coords[i][1], coords[i][0]]);
  }
  const lastCovered = coveredCoordinates[coveredCoordinates.length - 1];
  if (
    !lastCovered ||
    Math.abs(lastCovered[0] - bestClosest[0]) > 1e-7 ||
    Math.abs(lastCovered[1] - bestClosest[1]) > 1e-7
  ) {
    coveredCoordinates.push(bestClosest);
  }

  const remainingCoordinates: [number, number][] = [bestClosest];
  for (let i = bestSegIdx + 1; i < coords.length; i++) {
    const pt: [number, number] = [coords[i][1], coords[i][0]];
    const prev = remainingCoordinates[remainingCoordinates.length - 1];
    if (
      Math.abs(prev[0] - pt[0]) > 1e-7 ||
      Math.abs(prev[1] - pt[1]) > 1e-7
    ) {
      remainingCoordinates.push(pt);
    }
  }

  return {
    closestPoint: bestClosest,
    segmentIndex: bestSegIdx,
    distanceFromRouteMeters: bestDist,
    coveredCoordinates,
    remainingCoordinates
  };
}

function resolveManeuverKind(type?: string, modifier?: string): ManeuverKind {
  if (type === 'arrive') return 'arrive';
  if (type === 'depart') return 'depart';
  if (type === 'roundabout' || type === 'rotary' || type === 'exit roundabout') {
    return 'roundabout';
  }
  if (modifier === 'uturn') return 'uturn';
  if (modifier && modifier.includes('left')) return 'left';
  if (modifier && modifier.includes('right')) return 'right';
  return 'straight';
}

function formatOsrmStepInstruction(
  step: {
    name?: string;
    maneuver?: {
      type?: string;
      modifier?: string;
      exit?: number;
    };
  },
  destinationLabel: string
): string {
  const type = step.maneuver?.type || 'continue';
  const modifier = step.maneuver?.modifier || '';
  const exit = step.maneuver?.exit;
  const street = String(step.name || '').trim();
  const ontoStreet = street ? ` onto ${street}` : '';
  const onStreet = street ? ` on ${street}` : '';

  switch (type) {
    case 'depart':
      return `Head ${modifier ? modifier + ' ' : 'forward'}${onStreet}`.trim();
    case 'arrive':
      return `Arrive at ${destinationLabel}`;
    case 'roundabout':
    case 'rotary':
      return `Enter roundabout${exit ? ` and take exit ${exit}` : ''}${ontoStreet}`;
    case 'exit roundabout':
      return `Exit roundabout${ontoStreet}`;
    case 'turn':
    case 'end of road':
      if (modifier === 'uturn') return `Make a U-turn${ontoStreet}`;
      return `Turn ${modifier || 'ahead'}${ontoStreet}`;
    case 'fork':
      return `Keep ${modifier || 'straight'} at fork${ontoStreet}`;
    case 'merge':
      return `Merge ${modifier || ''}${ontoStreet}`.trim();
    case 'on ramp':
    case 'off ramp':
      return `Take ramp ${modifier || ''}${ontoStreet}`.trim();
    case 'new name':
    case 'continue':
    default:
      if (modifier && modifier !== 'straight' && modifier !== 'uturn') {
        return `Bear ${modifier}${ontoStreet}`;
      }
      if (modifier === 'uturn') {
        return `Make a U-turn${ontoStreet}`;
      }
      return `Continue straight${ontoStreet}`;
  }
}

interface OsrmApiResponse {
  code?: string;
  message?: string;
  routes?: Array<{
    distance: number;
    duration: number;
    geometry: GeoJSON.LineString;
    legs?: Array<{
      steps?: Array<{
        distance: number;
        duration: number;
        name?: string;
        maneuver?: {
          type?: string;
          modifier?: string;
          exit?: number;
          location?: [number, number];
        };
      }>;
    }>;
  }>;
}

/**
 * Fetches free turn-by-turn driving directions from the public OSRM API.
 * Falls back cleanly to a straight-line bearing guide if OSRM returns an error or network fails.
 */
export async function fetchOsrmRoute(
  origin: LatLngPoint,
  destination: LatLngPoint,
  signal?: AbortSignal
): Promise<{ route: ComputedRoute; warning?: string }> {
  const destLabel = destination.label || 'Selected Property';
  const url = `https://router.project-osrm.org/route/v1/driving/${origin.lng.toFixed(
    6
  )},${origin.lat.toFixed(6)};${destination.lng.toFixed(6)},${destination.lat.toFixed(
    6
  )}?overview=full&geometries=geojson&steps=true`;

  try {
    const response = await fetch(url, { signal });
    if (!response.ok) {
      throw new Error(`OSRM routing service returned HTTP ${response.status}`);
    }
    const data = (await response.json()) as OsrmApiResponse;
    if (data.code !== 'Ok' || !data.routes || data.routes.length === 0) {
      throw new Error(data.message || 'No drivable road route found between these coordinates.');
    }

    const primary = data.routes[0];
    const rawSteps = primary.legs?.[0]?.steps || [];
    const steps: RouteStep[] = rawSteps.map((st) => {
      const loc = st.maneuver?.location;
      const latLng: [number, number] =
        Array.isArray(loc) && loc.length >= 2 ? [loc[1], loc[0]] : [origin.lat, origin.lng];
      return {
        instruction: formatOsrmStepInstruction(st, destLabel),
        streetName: String(st.name || '').trim(),
        distanceMeters: Number(st.distance) || 0,
        durationSeconds: Number(st.duration) || 0,
        maneuverKind: resolveManeuverKind(st.maneuver?.type, st.maneuver?.modifier),
        location: latLng
      };
    });

    return {
      route: {
        origin,
        destination,
        distanceMeters: Number(primary.distance) || 0,
        durationSeconds: Number(primary.duration) || 0,
        geometry: primary.geometry,
        steps
      }
    };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }

    const directMeters = haversineDistanceMeters(origin, destination);
    const estSeconds = Math.max(30, Math.round(directMeters / 8.33)); // ~30 km/h urban estimate
    const fallbackGeometry: GeoJSON.LineString = {
      type: 'LineString',
      coordinates: [
        [origin.lng, origin.lat],
        [destination.lng, destination.lat]
      ]
    };

    const msg =
      err instanceof Error ? err.message : 'Unable to reach OSRM routing service.';

    return {
      warning: `${msg} Showing direct straight-line distance guide.`,
      route: {
        origin,
        destination,
        distanceMeters: directMeters,
        durationSeconds: estSeconds,
        geometry: fallbackGeometry,
        isFallbackStraightLine: true,
        steps: [
          {
            instruction: `Proceed directly toward ${destLabel}`,
            streetName: 'Direct Path (Road Routing Unavailable)',
            distanceMeters: directMeters,
            durationSeconds: estSeconds,
            maneuverKind: 'depart',
            location: [origin.lat, origin.lng]
          },
          {
            instruction: `Arrive at ${destLabel}`,
            streetName: '',
            distanceMeters: 0,
            durationSeconds: 0,
            maneuverKind: 'arrive',
            location: [destination.lat, destination.lng]
          }
        ]
      }
    };
  }
}
