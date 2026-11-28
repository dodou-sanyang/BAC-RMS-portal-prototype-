import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { CompoundProperty } from '../types';
import { formatGMD } from '../utils/numberToWords';
import {
  BAC_REFERENCE_LAT,
  BAC_REFERENCE_LNG,
  DecodedPlusCode,
  decodePropertyPlusCode,
  encodeLatLngToPlusCode
} from '../utils/plusCode';
import {
  ComputedRoute,
  LatLngPoint,
  ManeuverKind,
  computeBearingDegrees,
  fetchOsrmRoute,
  formatCardinalHeading,
  formatDistance,
  formatDuration,
  haversineDistanceMeters,
  projectPointOntoRoute
} from '../utils/routing';
import {
  AlertCircle,
  ArrowUp,
  Compass,
  CornerUpLeft,
  CornerUpRight,
  Crosshair,
  Flag,
  Layers,
  Loader2,
  LocateFixed,
  Map as MapIcon,
  MapPin,
  Navigation,
  RotateCcw,
  RotateCw,
  Route as RouteIcon,
  X
} from 'lucide-react';

interface PropertyMapViewProps {
  properties: CompoundProperty[];
  zone: string;
  hasActiveFilter?: boolean;
  onOpenPayment: (property: CompoundProperty) => void;
}

interface MappedProperty {
  property: CompoundProperty;
  coords: DecodedPlusCode;
  statusCategory: 'paid' | 'partial' | 'pending';
  statusLabel: string;
}

interface UserGpsLocation extends LatLngPoint {
  accuracy: number;
  heading: number | null;
  speed: number | null;
  headingSource?: 'compass' | 'gps' | 'movement';
}

interface MapToastState {
  type: 'info' | 'warning' | 'error';
  message: string;
  offerFallbackOrigin?: boolean;
}

type OrientationEventWithCompass = DeviceOrientationEvent & {
  webkitCompassHeading?: number;
};

type DeviceOrientationStaticWithPermission = typeof DeviceOrientationEvent & {
  requestPermission?: () => Promise<'granted' | 'denied'>;
};

const OSM_TILE_URL = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
const OSM_ATTRIBUTION = '&copy; OpenStreetMap contributors';
const ESRI_SATELLITE_URL =
  'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
const ESRI_ATTRIBUTION =
  'Tiles &copy; Esri &mdash; Source: Esri, i-cubed, USDA, USGS, AEX, GeoEye, Getmapping, Aerogrid, IGN, IGP, UPR-EGP, and the GIS User Community';

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function getStatusInfo(status?: string): {
  category: 'paid' | 'partial' | 'pending';
  label: string;
  badgeStyle: string;
} {
  const normalized = String(status || 'Pending').trim().toLowerCase();
  if (normalized === 'paid') {
    return {
      category: 'paid',
      label: 'Paid',
      badgeStyle: 'background:#ecfdf5;color:#065f46;border:1px solid #a7f3d0;'
    };
  }
  if (normalized === 'partial') {
    return {
      category: 'partial',
      label: 'Partial',
      badgeStyle: 'background:#fffbeb;color:#92400e;border:1px solid #fde68a;'
    };
  }
  return {
    category: 'pending',
    label: 'Pending',
    badgeStyle: 'background:#fef2f2;color:#991b1b;border:1px solid #fecaca;'
  };
}

function createPinIcon(category: 'paid' | 'partial' | 'pending'): L.DivIcon {
  return L.divIcon({
    className: 'bac-map-pin-wrapper',
    html: `<div class="bac-map-pin bac-map-pin--${category}"><div class="bac-map-pin-inner"></div></div>`,
    iconSize: [26, 26],
    iconAnchor: [13, 26],
    popupAnchor: [0, -24]
  });
}

function createUserLocationIcon(headingDeg: number | null): L.DivIcon {
  const hasHeading = typeof headingDeg === 'number' && Number.isFinite(headingDeg);
  const roundedDeg = hasHeading ? Math.round(((headingDeg % 360) + 360) % 360) : 0;
  const coneHtml = hasHeading
    ? `<div class="bac-user-heading-cone" style="transform: rotate(${roundedDeg}deg);">
         <svg width="56" height="56" viewBox="0 0 56 56" fill="none" aria-hidden="true">
           <path d="M28 28 L14 6 A24 24 0 0 1 42 6 Z" fill="rgba(37, 99, 235, 0.28)" />
           <polygon points="28,3 23,13 28,10.5 33,13" fill="#1d4ed8" stroke="#ffffff" stroke-width="1.2" stroke-linejoin="round" />
         </svg>
       </div>`
    : '';

  return L.divIcon({
    className: 'bac-user-location-wrapper',
    html: `<div class="bac-user-location-marker">
      ${coneHtml}
      <div class="bac-user-location-halo">
        <div class="bac-user-location-dot"></div>
      </div>
    </div>`,
    iconSize: [56, 56],
    iconAnchor: [28, 28],
    popupAnchor: [0, -18]
  });
}

function buildUserLocationPopupHtml(gps: UserGpsLocation, headingDeg: number | null): string {
  const headingLine =
    typeof headingDeg === 'number' && Number.isFinite(headingDeg)
      ? `<div style="font-family:'JetBrains Mono',monospace;font-size:11px;color:#1d4ed8;font-weight:700;margin-top:3px;">Heading: ${escapeHtml(
          formatCardinalHeading(headingDeg)
        )}</div>`
      : '';
  const plusCodeLine = gps.plusCode
    ? `<div style="font-family:'JetBrains Mono',monospace;font-size:11px;color:#0f172a;margin-top:2px;">Plus Code: <strong>${escapeHtml(
        gps.plusCode
      )}</strong></div>`
    : '';

  return `<div style="font-family:'Plus Jakarta Sans',sans-serif;font-size:12px;padding:6px 8px;">
    <strong style="color:#1d4ed8;">Your Live GPS Location</strong>
    <div style="font-family:'JetBrains Mono',monospace;font-size:11px;margin-top:4px;color:#334155;">
      ${gps.lat.toFixed(6)}, ${gps.lng.toFixed(6)}
    </div>
    ${plusCodeLine}
    ${headingLine}
    <div style="font-size:10px;color:#64748b;margin-top:2px;">Accuracy: &plusmn;${gps.accuracy} m</div>
  </div>`;
}

function createStartPinIcon(): L.DivIcon {
  return L.divIcon({
    className: 'bac-route-start-wrapper',
    html: '<div class="bac-route-start-pin">S</div>',
    iconSize: [24, 24],
    iconAnchor: [12, 12],
    popupAnchor: [0, -12]
  });
}

function findClosestUpcomingStepIndex(route: ComputedRoute, pos: LatLngPoint): number | null {
  if (!route.steps || route.steps.length === 0) return null;
  let bestIdx = 0;
  let bestDist = Infinity;
  for (let i = 0; i < route.steps.length; i++) {
    const st = route.steps[i];
    const d = haversineDistanceMeters(pos, { lat: st.location[0], lng: st.location[1] });
    if (d < bestDist) {
      bestDist = d;
      bestIdx = i;
    }
  }
  if (bestDist < 22 && bestIdx + 1 < route.steps.length) {
    return bestIdx + 1;
  }
  return bestIdx;
}

function renderManeuverIcon(kind: ManeuverKind) {
  switch (kind) {
    case 'depart':
      return <Navigation className="w-3.5 h-3.5 text-blue-700 shrink-0" />;
    case 'left':
      return <CornerUpLeft className="w-3.5 h-3.5 text-slate-700 shrink-0" />;
    case 'right':
      return <CornerUpRight className="w-3.5 h-3.5 text-slate-700 shrink-0" />;
    case 'roundabout':
      return <RotateCw className="w-3.5 h-3.5 text-slate-700 shrink-0" />;
    case 'uturn':
      return <RotateCcw className="w-3.5 h-3.5 text-amber-700 shrink-0" />;
    case 'arrive':
      return <Flag className="w-3.5 h-3.5 text-emerald-700 shrink-0" />;
    case 'straight':
    default:
      return <ArrowUp className="w-3.5 h-3.5 text-slate-700 shrink-0" />;
  }
}

export const PropertyMapView: React.FC<PropertyMapViewProps> = ({
  properties,
  zone,
  hasActiveFilter = false,
  onOpenPayment
}) => {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const streetLayerRef = useRef<L.TileLayer | null>(null);
  const satelliteLayerRef = useRef<L.TileLayer | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const userLocationLayerRef = useRef<L.LayerGroup | null>(null);
  const userCircleRef = useRef<L.Circle | null>(null);
  const userMarkerRef = useRef<L.Marker | null>(null);
  const routeLayerRef = useRef<L.LayerGroup | null>(null);
  const routeAbortRef = useRef<AbortController | null>(null);

  const onOpenPaymentRef = useRef(onOpenPayment);
  useEffect(() => {
    onOpenPaymentRef.current = onOpenPayment;
  }, [onOpenPayment]);

  const [baseLayer, setBaseLayer] = useState<'street' | 'satellite'>('street');
  const [userLocation, setUserLocation] = useState<UserGpsLocation | null>(null);
  const [compassHeading, setCompassHeading] = useState<number | null>(null);
  const [customOrigin, setCustomOrigin] = useState<LatLngPoint | null>(null);
  const [isLocating, setIsLocating] = useState(false);
  const [isTrackingGps, setIsTrackingGps] = useState(false);
  const [followUser, setFollowUser] = useState(true);
  const [isPickingStart, setIsPickingStart] = useState(false);
  const [isRouting, setIsRouting] = useState(false);
  const [activeRoute, setActiveRoute] = useState<ComputedRoute | null>(null);
  const [activeStepIndex, setActiveStepIndex] = useState<number | null>(null);
  const [liveNextStepIndex, setLiveNextStepIndex] = useState<number | null>(null);
  const [hasArrived, setHasArrived] = useState(false);
  const [rerouteNotice, setRerouteNotice] = useState<string | null>(null);
  const [mapToast, setMapToast] = useState<MapToastState | null>(null);

  // Refs synced with latest state for Leaflet native event listeners (StrictMode-resilient)
  const userLocationRef = useRef<UserGpsLocation | null>(null);
  const compassHeadingRef = useRef<number | null>(null);
  const customOriginRef = useRef<LatLngPoint | null>(null);
  const isTrackingGpsRef = useRef(false);
  const followUserRef = useRef(true);
  const firstFixPendingRef = useRef(false);
  const isPickingStartRef = useRef(false);
  const activeRouteRef = useRef<ComputedRoute | null>(null);
  const routeUsesLiveGpsRef = useRef(false);
  const pendingDestinationRef = useRef<LatLngPoint | null>(null);
  const lastRoutedOriginRef = useRef<LatLngPoint | null>(null);
  const lastRouteFetchAtRef = useRef<number>(0);
  const coveredTrailRef = useRef<[number, number][]>([]);
  const activeDestKeyRef = useRef<string>('');
  const lastCompassIconUpdateAtRef = useRef<number>(0);
  const lastCompassIconHeadingRef = useRef<number | null>(null);

  useEffect(() => {
    userLocationRef.current = userLocation;
  }, [userLocation]);

  useEffect(() => {
    compassHeadingRef.current = compassHeading;
  }, [compassHeading]);

  useEffect(() => {
    customOriginRef.current = customOrigin;
  }, [customOrigin]);

  useEffect(() => {
    isTrackingGpsRef.current = isTrackingGps;
  }, [isTrackingGps]);

  useEffect(() => {
    followUserRef.current = followUser;
  }, [followUser]);

  useEffect(() => {
    isPickingStartRef.current = isPickingStart;
  }, [isPickingStart]);

  useEffect(() => {
    activeRouteRef.current = activeRoute;
  }, [activeRoute]);

  const effectiveHeadingDeg = useMemo(() => {
    if (userLocation?.heading !== null && userLocation?.heading !== undefined) {
      return userLocation.heading;
    }
    return compassHeading;
  }, [userLocation?.heading, compassHeading]);

  const { mappedProperties, skippedCount, counts } = useMemo(() => {
    const safeList = Array.isArray(properties) ? properties : [];
    const mapped: MappedProperty[] = [];
    let skipped = 0;
    let paid = 0;
    let partial = 0;
    let pending = 0;

    for (const prop of safeList) {
      const decoded = decodePropertyPlusCode(prop?.plusCode);
      if (!decoded) {
        skipped++;
        continue;
      }
      const statusInfo = getStatusInfo(prop.status);
      if (statusInfo.category === 'paid') paid++;
      else if (statusInfo.category === 'partial') partial++;
      else pending++;

      mapped.push({
        property: prop,
        coords: decoded,
        statusCategory: statusInfo.category,
        statusLabel: statusInfo.label
      });
    }

    return {
      mappedProperties: mapped,
      skippedCount: skipped,
      counts: { paid, partial, pending, totalFiltered: safeList.length }
    };
  }, [properties]);

  const drawRouteOnMap = useCallback(
    (
      route: ComputedRoute,
      originIsGps: boolean,
      skipFitBounds = false,
      currentUserPos?: LatLngPoint | null
    ) => {
      const map = mapInstanceRef.current;
      const routeLayer = routeLayerRef.current;
      if (!map || !routeLayer) return;

      routeLayer.clearLayers();

      if (!originIsGps) {
        const startMarker = L.marker([route.origin.lat, route.origin.lng], {
          icon: createStartPinIcon(),
          title: route.origin.label || 'Route Start Point'
        }).bindPopup(
          `<div style="font-family:'Plus Jakarta Sans',sans-serif;font-size:12px;padding:6px 8px;">
            <strong>Start Point</strong><br/>
            <span style="font-family:'JetBrains Mono',monospace;font-size:11px;">${escapeHtml(
              route.origin.label || `${route.origin.lat.toFixed(5)}, ${route.origin.lng.toFixed(5)}`
            )}</span>
          </div>`
        );
        startMarker.addTo(routeLayer);
      }

      const fullLatLngs: [number, number][] = (route.geometry?.coordinates || []).map((c) => [
        c[1],
        c[0]
      ]);

      const projection =
        originIsGps && currentUserPos
          ? projectPointOntoRoute(currentUserPos, route.geometry)
          : null;

      const remainingLatLngs =
        projection && projection.remainingCoordinates.length >= 2
          ? projection.remainingCoordinates
          : fullLatLngs;

      // Remaining active route ahead (normal blue or amber dashed fallback)
      let boundsTarget: L.Polyline | null = null;
      if (remainingLatLngs.length >= 2) {
        L.polyline(remainingLatLngs, {
          color: '#ffffff',
          weight: 8,
          opacity: 0.85,
          lineJoin: 'round',
          lineCap: 'round'
        }).addTo(routeLayer);

        const mainLine = L.polyline(remainingLatLngs, {
          color: route.isFallbackStraightLine ? '#d97706' : '#2563eb',
          weight: 4.5,
          opacity: 0.95,
          dashArray: route.isFallbackStraightLine ? '8 8' : undefined,
          lineJoin: 'round',
          lineCap: 'round'
        }).addTo(routeLayer);
        boundsTarget = mainLine;
      }

      // Already covered route segment along current path (light blue)
      if (
        projection &&
        projection.coveredCoordinates.length >= 2 &&
        projection.distanceFromRouteMeters <= 40
      ) {
        L.polyline(projection.coveredCoordinates, {
          color: '#ffffff',
          weight: 7,
          opacity: 0.8,
          lineJoin: 'round',
          lineCap: 'round'
        }).addTo(routeLayer);

        L.polyline(projection.coveredCoordinates, {
          color: '#7dd3fc',
          weight: 5,
          opacity: 0.95,
          lineJoin: 'round',
          lineCap: 'round'
        }).addTo(routeLayer);
      }

      // Accumulated live GPS breadcrumb trail (preserves walked shortcut path in light blue across reroutes)
      if (originIsGps && coveredTrailRef.current.length >= 2) {
        L.polyline(coveredTrailRef.current, {
          color: '#e0f2fe',
          weight: 7,
          opacity: 0.75,
          lineJoin: 'round',
          lineCap: 'round'
        }).addTo(routeLayer);

        L.polyline(coveredTrailRef.current, {
          color: '#7dd3fc',
          weight: 5,
          opacity: 0.95,
          lineJoin: 'round',
          lineCap: 'round'
        }).addTo(routeLayer);
      }

      if (!skipFitBounds) {
        const allBounds =
          fullLatLngs.length >= 2 ? L.latLngBounds(fullLatLngs) : boundsTarget?.getBounds();
        if (allBounds && allBounds.isValid()) {
          map.fitBounds(allBounds, { padding: [52, 52], maxZoom: 17 });
        }
      }
      window.setTimeout(() => {
        map.invalidateSize();
      }, 60);
    },
    []
  );

  const computeAndRenderRoute = useCallback(
    async (
      origin: LatLngPoint,
      destination: LatLngPoint,
      originIsGps: boolean,
      options?: { skipFitBounds?: boolean; isLiveRefresh?: boolean; deviationReroute?: boolean }
    ) => {
      const isLiveRefresh = Boolean(options?.isLiveRefresh);
      const skipFitBounds = Boolean(options?.skipFitBounds);

      if (routeAbortRef.current) {
        routeAbortRef.current.abort();
      }
      const controller = new AbortController();
      routeAbortRef.current = controller;

      if (!isLiveRefresh) {
        setIsRouting(true);
        setActiveStepIndex(null);
        setRerouteNotice(null);
      }

      lastRoutedOriginRef.current = { lat: origin.lat, lng: origin.lng };
      lastRouteFetchAtRef.current = Date.now();

      try {
        const { route, warning } = await fetchOsrmRoute(
          origin,
          destination,
          controller.signal
        );
        if (controller.signal.aborted) return;

        setActiveRoute(route);
        const latestPos = originIsGps ? userLocationRef.current || origin : origin;
        const distToDest = haversineDistanceMeters(latestPos, destination);
        setHasArrived(distToDest <= 25);
        setLiveNextStepIndex(findClosestUpcomingStepIndex(route, latestPos));
        drawRouteOnMap(route, originIsGps, skipFitBounds, originIsGps ? latestPos : null);

        if (options?.deviationReroute) {
          setRerouteNotice('Route updated from your current location');
        }

        if (warning && !isLiveRefresh) {
          setMapToast({ type: 'warning', message: warning });
        } else if (!isLiveRefresh) {
          setMapToast(null);
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (!isLiveRefresh) {
          setMapToast({
            type: 'error',
            message:
              err instanceof Error
                ? err.message
                : 'Unable to calculate driving directions right now.'
          });
        }
      } finally {
        if (!controller.signal.aborted && !isLiveRefresh) {
          setIsRouting(false);
        }
      }
    },
    [drawRouteOnMap]
  );

  const computeAndRenderRouteRef = useRef(computeAndRenderRoute);
  useEffect(() => {
    computeAndRenderRouteRef.current = computeAndRenderRoute;
  }, [computeAndRenderRoute]);

  const requestOrientationPermissionIfNeeded = useCallback(async () => {
    if (typeof window === 'undefined' || typeof DeviceOrientationEvent === 'undefined') return;
    const devOrient = DeviceOrientationEvent as DeviceOrientationStaticWithPermission;
    if (typeof devOrient.requestPermission === 'function') {
      try {
        await devOrient.requestPermission();
      } catch {
        // Ignore if user denies compass permission; GPS/movement bearing still works
      }
    }
  }, []);

  const startLiveGpsTracking = useCallback(
    (centerOnFirstFix: boolean) => {
      const map = mapInstanceRef.current;
      if (!map) return;

      void requestOrientationPermissionIfNeeded();
      firstFixPendingRef.current = centerOnFirstFix;
      setFollowUser(centerOnFirstFix || followUserRef.current);

      if (!isTrackingGpsRef.current) {
        isTrackingGpsRef.current = true;
        setIsLocating(true);
        setIsTrackingGps(true);
        map.locate({
          watch: true,
          setView: false,
          maxZoom: 16,
          enableHighAccuracy: true,
          maximumAge: 1500,
          timeout: 15000
        });
      } else if (centerOnFirstFix && userLocationRef.current) {
        setFollowUser(true);
        map.setView([userLocationRef.current.lat, userLocationRef.current.lng], Math.max(map.getZoom(), 16), {
          animate: true
        });
      }
    },
    [requestOrientationPermissionIfNeeded]
  );

  const stopLiveGpsTracking = useCallback(() => {
    const map = mapInstanceRef.current;
    if (map) {
      map.stopLocate();
    }
    isTrackingGpsRef.current = false;
    userLocationLayerRef.current?.clearLayers();
    userCircleRef.current = null;
    userMarkerRef.current = null;
    userLocationRef.current = null;
    compassHeadingRef.current = null;
    lastCompassIconHeadingRef.current = null;
    setUserLocation(null);
    setCompassHeading(null);
    setIsLocating(false);
    setIsTrackingGps(false);
    setFollowUser(false);
    firstFixPendingRef.current = false;
  }, []);

  const handleClearRoute = useCallback(() => {
    if (routeAbortRef.current) {
      routeAbortRef.current.abort();
      routeAbortRef.current = null;
    }
    routeLayerRef.current?.clearLayers();
    pendingDestinationRef.current = null;
    routeUsesLiveGpsRef.current = false;
    lastRoutedOriginRef.current = null;
    lastRouteFetchAtRef.current = 0;
    coveredTrailRef.current = [];
    activeDestKeyRef.current = '';
    setActiveRoute(null);
    setCustomOrigin(null);
    setActiveStepIndex(null);
    setLiveNextStepIndex(null);
    setHasArrived(false);
    setRerouteNotice(null);
    setIsPickingStart(false);
    setIsRouting(false);
    setMapToast(null);
    window.setTimeout(() => {
      mapInstanceRef.current?.invalidateSize();
    }, 60);
  }, []);

  const handleLocateMe = useCallback(() => {
    setMapToast(null);
    setCustomOrigin(null);
    if (activeRouteRef.current) {
      routeUsesLiveGpsRef.current = true;
    }
    startLiveGpsTracking(true);
  }, [startLiveGpsTracking]);

  const handleRecenterUser = useCallback(() => {
    const map = mapInstanceRef.current;
    const gps = userLocationRef.current;
    setFollowUser(true);
    if (map && gps) {
      map.setView([gps.lat, gps.lng], Math.max(map.getZoom(), 16), { animate: true });
    }
  }, []);

  const startDirectionsToProperty = useCallback(
    (destination: LatLngPoint) => {
      const map = mapInstanceRef.current;
      if (!map) return;

      map.closePopup();
      setHasArrived(false);
      setRerouteNotice(null);

      const destKey = `${destination.lat.toFixed(6)},${destination.lng.toFixed(6)}`;
      if (activeDestKeyRef.current !== destKey) {
        coveredTrailRef.current = [];
        activeDestKeyRef.current = destKey;
      }

      if (customOriginRef.current) {
        routeUsesLiveGpsRef.current = false;
        coveredTrailRef.current = [];
        void computeAndRenderRouteRef.current(customOriginRef.current, destination, false);
        return;
      }

      // Live GPS navigation mode: track continuously as user moves toward property
      routeUsesLiveGpsRef.current = true;
      startLiveGpsTracking(false);

      if (userLocationRef.current) {
        coveredTrailRef.current = [[userLocationRef.current.lat, userLocationRef.current.lng]];
        void computeAndRenderRouteRef.current(userLocationRef.current, destination, true);
        return;
      }

      pendingDestinationRef.current = destination;
      setIsLocating(true);
      setMapToast({
        type: 'info',
        message: `Finding your live GPS location to calculate directions to ${
          destination.label || 'property'
        }...`
      });
    },
    [startLiveGpsTracking]
  );

  const startDirectionsRef = useRef(startDirectionsToProperty);
  useEffect(() => {
    startDirectionsRef.current = startDirectionsToProperty;
  }, [startDirectionsToProperty]);

  const handleUseFallbackOrigin = useCallback(() => {
    const dest = pendingDestinationRef.current || activeRouteRef.current?.destination;
    const origin: LatLngPoint = {
      lat: BAC_REFERENCE_LAT,
      lng: BAC_REFERENCE_LNG,
      label: 'Brikama / West Coast Center',
      plusCode: encodeLatLngToPlusCode(BAC_REFERENCE_LAT, BAC_REFERENCE_LNG)
    };
    routeUsesLiveGpsRef.current = false;
    coveredTrailRef.current = [];
    setCustomOrigin(origin);
    setMapToast(null);
    if (dest) {
      pendingDestinationRef.current = null;
      void computeAndRenderRouteRef.current(origin, dest, false);
    } else if (routeLayerRef.current) {
      routeLayerRef.current.clearLayers();
      L.marker([origin.lat, origin.lng], {
        icon: createStartPinIcon(),
        title: origin.label
      }).addTo(routeLayerRef.current);
      mapInstanceRef.current?.setView([origin.lat, origin.lng], 14);
    }
  }, []);

  // Listen to device compass orientation while live GPS tracking is active
  useEffect(() => {
    if (!isTrackingGps || typeof window === 'undefined') return;

    const handleDeviceOrientation = (ev: Event) => {
      const event = ev as OrientationEventWithCompass;
      let headingDeg: number | null = null;

      if (
        typeof event.webkitCompassHeading === 'number' &&
        Number.isFinite(event.webkitCompassHeading)
      ) {
        headingDeg = event.webkitCompassHeading;
      } else if (typeof event.alpha === 'number' && Number.isFinite(event.alpha)) {
        // Convert CCW alpha into clockwise compass bearing (0=N, 90=E, 180=S, 270=W)
        headingDeg = 360 - event.alpha;
      }

      if (headingDeg === null) return;
      const normalized = ((headingDeg % 360) + 360) % 360;
      compassHeadingRef.current = normalized;

      const gps = userLocationRef.current;
      const isActivelyMovingByGps =
        gps && gps.headingSource === 'gps' && (gps.speed || 0) > 0.5;

      // Rotate the SVG cone smoothly without recreating markers at 60Hz
      if (!isActivelyMovingByGps && userMarkerRef.current) {
        const markerEl = userMarkerRef.current.getElement();
        const coneEl = markerEl?.querySelector<HTMLElement>('.bac-user-heading-cone');
        if (coneEl) {
          coneEl.style.transform = `rotate(${Math.round(normalized)}deg)`;
        } else {
          // Marker previously didn't have a heading cone yet
          userMarkerRef.current.setIcon(createUserLocationIcon(normalized));
        }
      }

      const now = Date.now();
      const prevDeg = lastCompassIconHeadingRef.current;
      const delta =
        prevDeg === null
          ? 360
          : Math.min(Math.abs(normalized - prevDeg), 360 - Math.abs(normalized - prevDeg));
      if (delta >= 4 && now - lastCompassIconUpdateAtRef.current >= 160) {
        lastCompassIconUpdateAtRef.current = now;
        lastCompassIconHeadingRef.current = normalized;
        setCompassHeading(normalized);
        if (!isActivelyMovingByGps && userMarkerRef.current && gps) {
          userMarkerRef.current.setPopupContent(buildUserLocationPopupHtml(gps, normalized));
        }
      }
    };

    window.addEventListener('deviceorientationabsolute', handleDeviceOrientation, true);
    window.addEventListener('deviceorientation', handleDeviceOrientation, true);

    return () => {
      window.removeEventListener('deviceorientationabsolute', handleDeviceOrientation, true);
      window.removeEventListener('deviceorientation', handleDeviceOrientation, true);
    };
  }, [isTrackingGps]);

  // Initialize Leaflet map safely once (StrictMode-resilient cleanup)
  useEffect(() => {
    const container = mapContainerRef.current;
    if (!container || mapInstanceRef.current) return;
    if ((container as HTMLDivElement & { _leaflet_id?: number })._leaflet_id) return;

    const map = L.map(container, {
      center: [BAC_REFERENCE_LAT, BAC_REFERENCE_LNG],
      zoom: 12,
      zoomControl: true
    });

    const streetLayer = L.tileLayer(OSM_TILE_URL, {
      attribution: OSM_ATTRIBUTION,
      maxZoom: 19
    });
    const satelliteLayer = L.tileLayer(ESRI_SATELLITE_URL, {
      attribution: ESRI_ATTRIBUTION,
      maxZoom: 19
    });

    streetLayer.addTo(map);

    const routeGroup = L.layerGroup().addTo(map);
    const gpsGroup = L.layerGroup().addTo(map);
    const markersGroup = L.layerGroup().addTo(map);

    mapInstanceRef.current = map;
    streetLayerRef.current = streetLayer;
    satelliteLayerRef.current = satelliteLayer;
    routeLayerRef.current = routeGroup;
    userLocationLayerRef.current = gpsGroup;
    markersLayerRef.current = markersGroup;

    // Pause auto-follow if the collector manually drags the map to inspect nearby plots
    map.on('dragstart', () => {
      if (isTrackingGpsRef.current && followUserRef.current) {
        setFollowUser(false);
      }
    });

    map.on('locationfound', (e: L.LocationEvent) => {
      if (!isTrackingGpsRef.current) return;
      setIsLocating(false);
      const { lat, lng } = e.latlng;
      const accuracy = Math.round(e.accuracy || 0);
      const gpsPlusCode = encodeLatLngToPlusCode(lat, lng);
      const prevGps = userLocationRef.current;
      const rawSpeed = typeof e.speed === 'number' && Number.isFinite(e.speed) ? e.speed : null;
      const rawGpsHeading =
        typeof e.heading === 'number' && Number.isFinite(e.heading) ? e.heading : null;

      let resolvedHeading: number | null = prevGps?.heading ?? null;
      let headingSource: 'compass' | 'gps' | 'movement' | undefined = prevGps?.headingSource;

      if (rawGpsHeading !== null && rawSpeed !== null && rawSpeed > 0.5) {
        resolvedHeading = ((rawGpsHeading % 360) + 360) % 360;
        headingSource = 'gps';
      } else if (prevGps) {
        const movedSincePrev = haversineDistanceMeters(prevGps, { lat, lng });
        if (movedSincePrev >= 3) {
          resolvedHeading = computeBearingDegrees(prevGps, { lat, lng });
          headingSource = 'movement';
        } else if (compassHeadingRef.current !== null) {
          resolvedHeading = compassHeadingRef.current;
          headingSource = 'compass';
        }
      } else if (compassHeadingRef.current !== null) {
        resolvedHeading = compassHeadingRef.current;
        headingSource = 'compass';
      }

      const gpsPoint: UserGpsLocation = {
        lat,
        lng,
        accuracy,
        heading: resolvedHeading,
        speed: rawSpeed,
        headingSource,
        plusCode: gpsPlusCode,
        label: 'Your Live GPS Location'
      };

      userLocationRef.current = gpsPoint;
      setUserLocation(gpsPoint);

      // Update accuracy circle & directional GPS marker in place
      if (!userCircleRef.current) {
        userCircleRef.current = L.circle(e.latlng, {
          radius: Math.max(15, accuracy),
          color: '#2563eb',
          fillColor: '#3b82f6',
          fillOpacity: 0.14,
          weight: 1.5
        }).addTo(gpsGroup);
      } else {
        userCircleRef.current.setLatLng(e.latlng);
        userCircleRef.current.setRadius(Math.max(15, accuracy));
      }

      const iconHeading = resolvedHeading ?? compassHeadingRef.current;
      const popupHtml = buildUserLocationPopupHtml(gpsPoint, iconHeading);
      if (!userMarkerRef.current) {
        userMarkerRef.current = L.marker(e.latlng, {
          icon: createUserLocationIcon(iconHeading),
          title: 'Your Live GPS Location',
          zIndexOffset: 600
        })
          .bindPopup(popupHtml)
          .addTo(gpsGroup);
      } else {
        userMarkerRef.current.setLatLng(e.latlng);
        userMarkerRef.current.setIcon(createUserLocationIcon(iconHeading));
        userMarkerRef.current.setPopupContent(popupHtml);
      }

      // Pan / center map on user when appropriate
      if (firstFixPendingRef.current) {
        firstFixPendingRef.current = false;
        map.setView(e.latlng, Math.max(map.getZoom(), 16), { animate: true });
      } else if (followUserRef.current && !pendingDestinationRef.current) {
        map.panTo(e.latlng, { animate: true, duration: 0.45 });
      }

      // Start route if waiting for initial GPS lock
      const waitingDest = pendingDestinationRef.current;
      if (waitingDest) {
        pendingDestinationRef.current = null;
        routeUsesLiveGpsRef.current = true;
        coveredTrailRef.current = [[gpsPoint.lat, gpsPoint.lng]];
        void computeAndRenderRouteRef.current(gpsPoint, waitingDest, true);
        return;
      }

      // Live dynamic route + covered path progress + deviation/shortcut rerouting
      const currentRoute = activeRouteRef.current;
      if (currentRoute && routeUsesLiveGpsRef.current && !customOriginRef.current) {
        const trail = coveredTrailRef.current;
        const lastTrail = trail.length > 0 ? trail[trail.length - 1] : null;
        if (
          !lastTrail ||
          haversineDistanceMeters({ lat: lastTrail[0], lng: lastTrail[1] }, gpsPoint) >= 2.5
        ) {
          trail.push([gpsPoint.lat, gpsPoint.lng]);
        }

        const projection = projectPointOntoRoute(gpsPoint, currentRoute.geometry);
        const distToDest = haversineDistanceMeters(gpsPoint, currentRoute.destination);
        const arrivedNow = distToDest <= 25;
        setHasArrived(arrivedNow);
        setLiveNextStepIndex(findClosestUpcomingStepIndex(currentRoute, gpsPoint));

        // Immediately advance light-blue covered path & shorten remaining normal route
        drawRouteOnMap(currentRoute, true, true, gpsPoint);

        if (!arrivedNow) {
          const prevOrigin = lastRoutedOriginRef.current || currentRoute.origin;
          const movedMeters = haversineDistanceMeters(prevOrigin, gpsPoint);
          const elapsedMs = Date.now() - lastRouteFetchAtRef.current;
          const offRouteMeters = projection ? projection.distanceFromRouteMeters : 0;
          const isDeviation = offRouteMeters >= 28 && elapsedMs >= 3000;
          const isPeriodicProgress =
            (movedMeters >= 15 && elapsedMs >= 5000) ||
            (movedMeters >= 40 && elapsedMs >= 2500);

          if (isDeviation || isPeriodicProgress) {
            void computeAndRenderRouteRef.current(
              gpsPoint,
              currentRoute.destination,
              true,
              {
                skipFitBounds: true,
                isLiveRefresh: true,
                deviationReroute: isDeviation
              }
            );
          }
        }
      } else {
        setMapToast((prev) => (prev?.type === 'info' ? null : prev));
      }
    });

    map.on('locationerror', (e: L.ErrorEvent) => {
      setIsLocating(false);
      setIsTrackingGps(false);
      firstFixPendingRef.current = false;
      const hadPendingDest = Boolean(pendingDestinationRef.current);
      const rawMsg = e.message || 'Location access denied or GPS signal unavailable.';
      setMapToast({
        type: 'warning',
        message: hadPendingDest
          ? `GPS unavailable (${rawMsg}). Pick a starting point on the map or route from Brikama center.`
          : `Unable to detect GPS location (${rawMsg}). You can still click "Pick Start" to choose any map point.`,
        offerFallbackOrigin: hadPendingDest
      });
    });

    map.on('click', (e: L.LeafletMouseEvent) => {
      if (!isPickingStartRef.current) return;
      const { lat, lng } = e.latlng;
      const pickedPlusCode = encodeLatLngToPlusCode(lat, lng);
      const pickedOrigin: LatLngPoint = {
        lat,
        lng,
        plusCode: pickedPlusCode,
        label: pickedPlusCode
          ? `Map Point (${pickedPlusCode})`
          : `${lat.toFixed(5)}, ${lng.toFixed(5)}`
      };

      setIsPickingStart(false);
      setCustomOrigin(pickedOrigin);
      routeUsesLiveGpsRef.current = false;
      coveredTrailRef.current = [];
      setRerouteNotice(null);
      setMapToast(null);

      const targetDest =
        pendingDestinationRef.current || activeRouteRef.current?.destination;

      if (targetDest) {
        pendingDestinationRef.current = null;
        void computeAndRenderRouteRef.current(pickedOrigin, targetDest, false);
      } else {
        routeGroup.clearLayers();
        L.marker([lat, lng], {
          icon: createStartPinIcon(),
          title: pickedOrigin.label
        })
          .bindPopup(
            `<div style="font-family:'Plus Jakarta Sans',sans-serif;font-size:12px;padding:6px 8px;">
              <strong>Route Start Point</strong><br/>
              <span style="font-family:'JetBrains Mono',monospace;font-size:11px;">${escapeHtml(
                pickedOrigin.label
              )}</span><br/>
              <span style="font-size:11px;color:#64748b;">Now click any property marker and select Show Directions.</span>
            </div>`
          )
          .addTo(routeGroup)
          .openPopup();
      }
    });

    const resizeTimer = window.setTimeout(() => {
      map.invalidateSize();
    }, 60);

    return () => {
      window.clearTimeout(resizeTimer);
      if (routeAbortRef.current) {
        routeAbortRef.current.abort();
        routeAbortRef.current = null;
      }
      map.stopLocate();
      map.remove();
      mapInstanceRef.current = null;
      streetLayerRef.current = null;
      satelliteLayerRef.current = null;
      markersLayerRef.current = null;
      userLocationLayerRef.current = null;
      userCircleRef.current = null;
      userMarkerRef.current = null;
      routeLayerRef.current = null;
    };
  }, []);

  // Switch seamlessly between OpenStreetMap Street View and Esri Satellite View
  useEffect(() => {
    const map = mapInstanceRef.current;
    const street = streetLayerRef.current;
    const satellite = satelliteLayerRef.current;
    if (!map || !street || !satellite) return;

    if (baseLayer === 'satellite') {
      if (map.hasLayer(street)) map.removeLayer(street);
      if (!map.hasLayer(satellite)) {
        satellite.addTo(map);
        satellite.bringToBack();
      }
    } else {
      if (map.hasLayer(satellite)) map.removeLayer(satellite);
      if (!map.hasLayer(street)) {
        street.addTo(map);
        street.bringToBack();
      }
    }
  }, [baseLayer]);

  // Update map cursor in "Pick Start" mode
  useEffect(() => {
    const container = mapContainerRef.current;
    if (!container) return;
    container.style.cursor = isPickingStart ? 'crosshair' : '';
  }, [isPickingStart]);

  // Resize Leaflet container smoothly when Directions sidebar opens/closes
  useEffect(() => {
    const timer = window.setTimeout(() => {
      mapInstanceRef.current?.invalidateSize();
    }, 80);
    return () => window.clearTimeout(timer);
  }, [Boolean(activeRoute)]);

  // Plot property markers whenever filtered/mapped properties change
  useEffect(() => {
    const map = mapInstanceRef.current;
    const layerGroup = markersLayerRef.current;
    if (!map || !layerGroup) return;

    layerGroup.clearLayers();

    if (mappedProperties.length === 0) {
      if (!activeRouteRef.current) {
        map.setView([BAC_REFERENCE_LAT, BAC_REFERENCE_LNG], 12);
      }
      window.setTimeout(() => map.invalidateSize(), 40);
      return;
    }

    const bounds: L.LatLngTuple[] = [];

    mappedProperties.forEach(({ property, coords, statusCategory, statusLabel }) => {
      const statusInfo = getStatusInfo(property.status);
      const idLabel = property.compoundId
        ? property.compoundId
        : `Row ${property.rowNumber ?? 'N/A'}`;
      const ownerLabel = property.particulars || 'Property Owner / Occupier';
      const plusCodeDisplay = coords.wasShort
        ? `${coords.originalCode} (${coords.fullCode})`
        : coords.fullCode;
      const gmapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
        `${coords.lat.toFixed(6)},${coords.lng.toFixed(6)}`
      )}`;

      const popupHtml = `
        <div style="font-family:'Plus Jakarta Sans',system-ui,sans-serif;color:#1e293b;">
          <div style="background:#374151;color:#ffffff;padding:10px 12px;border-bottom:2px solid #d4af37;display:flex;align-items:center;justify-content:space-between;gap:8px;">
            <div>
              <div style="font-family:'JetBrains Mono',monospace;font-weight:800;font-size:13px;letter-spacing:0.02em;">${escapeHtml(idLabel)}</div>
              <div style="font-size:10px;color:#d1d5db;">${escapeHtml(zone)} Zone</div>
            </div>
            <span style="padding:2px 8px;border-radius:9999px;font-size:10px;font-weight:700;${statusInfo.badgeStyle}">${escapeHtml(statusLabel)}</span>
          </div>
          <div style="padding:10px 12px;font-size:12px;line-height:1.45;">
            <div style="font-weight:700;color:#0f172a;margin-bottom:6px;">${escapeHtml(ownerLabel)}</div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:8px;margin-bottom:8px;">
              <div>
                <div style="font-size:10px;color:#64748b;">Total Amount</div>
                <div style="font-family:'JetBrains Mono',monospace;font-weight:700;color:#0f172a;">${escapeHtml(formatGMD(property.totalAmount))}</div>
              </div>
              <div>
                <div style="font-size:10px;color:#64748b;">Amount Paid</div>
                <div style="font-family:'JetBrains Mono',monospace;font-weight:700;color:#047857;">${escapeHtml(formatGMD(property.amountPaid))}</div>
              </div>
              <div>
                <div style="font-size:10px;color:#64748b;">Balance</div>
                <div style="font-family:'JetBrains Mono',monospace;font-weight:800;color:${property.balance > 0 ? '#b45309' : '#64748b'};">${escapeHtml(formatGMD(property.balance))}</div>
              </div>
              <div>
                <div style="font-size:10px;color:#64748b;">Plus Code</div>
                <div style="font-family:'JetBrains Mono',monospace;font-size:10px;font-weight:600;color:#334155;word-break:break-all;">${escapeHtml(plusCodeDisplay)}</div>
              </div>
            </div>
            <div style="display:flex;gap:6px;margin-top:6px;">
              <button
                type="button"
                data-get-directions="true"
                style="flex:1;display:inline-flex;align-items:center;justify-content:center;gap:4px;padding:7px 8px;border-radius:7px;background:#1d4ed8;border:none;color:#ffffff;font-size:11px;font-weight:700;cursor:pointer;"
              >
                Show Directions
              </button>
              <button
                type="button"
                data-collect-payment="true"
                style="flex:1;display:inline-flex;align-items:center;justify-content:center;gap:4px;padding:7px 8px;border-radius:7px;background:#374151;border:none;color:#ffffff;font-size:11px;font-weight:700;cursor:pointer;"
              >
                Collect Payment
              </button>
            </div>
            <div style="margin-top:6px;text-align:center;">
              <a
                href="${escapeHtml(gmapsUrl)}"
                target="_blank"
                rel="noopener noreferrer"
                style="font-size:10.5px;font-weight:600;color:#475569;text-decoration:underline;"
              >
                Open coordinates in Google Maps
              </a>
            </div>
          </div>
        </div>
      `;

      const marker = L.marker([coords.lat, coords.lng], {
        icon: createPinIcon(statusCategory),
        title: `${idLabel} · ${ownerLabel}`
      });

      marker.bindPopup(popupHtml, {
        className: 'bac-leaflet-popup',
        maxWidth: 300
      });

      marker.on('popupopen', (e) => {
        const popupEl = e.popup.getElement();
        if (!popupEl) return;

        const directionsBtn = popupEl.querySelector<HTMLButtonElement>(
          '[data-get-directions="true"]'
        );
        if (directionsBtn) {
          directionsBtn.onclick = () => {
            startDirectionsRef.current({
              lat: coords.lat,
              lng: coords.lng,
              label: `${idLabel} · ${ownerLabel}`,
              plusCode: coords.fullCode
            });
          };
        }

        const collectBtn = popupEl.querySelector<HTMLButtonElement>(
          '[data-collect-payment="true"]'
        );
        if (collectBtn) {
          collectBtn.onclick = () => {
            map.closePopup();
            onOpenPaymentRef.current(property);
          };
        }
      });

      marker.addTo(layerGroup);
      bounds.push([coords.lat, coords.lng]);
    });

    if (!activeRouteRef.current) {
      if (bounds.length === 1) {
        map.setView(bounds[0], 16);
      } else {
        map.fitBounds(bounds, { padding: [44, 44], maxZoom: 16 });
      }
    }

    window.setTimeout(() => {
      map.invalidateSize();
    }, 50);
  }, [mappedProperties, zone]);

  const activeLiveStep =
    activeRoute && liveNextStepIndex !== null ? activeRoute.steps[liveNextStepIndex] : null;

  return (
    <div className="bg-white rounded-xl border border-gray-200 shadow-xs overflow-hidden">
      {/* Map Header & Legend Bar */}
      <div className="px-4 py-3 bg-slate-50 border-b border-gray-200 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <div className="inline-flex items-center gap-1.5 font-bold text-gray-900">
            <MapPin className="w-4 h-4 text-[#374151]" />
            <span>{zone} Zone Collector Map</span>
          </div>
          <span className="text-slate-400" aria-hidden="true">
            &middot;
          </span>
          <span className="font-mono tabular-nums font-semibold text-gray-700">
            {mappedProperties.length} / {counts.totalFiltered} mapped
          </span>
          {skippedCount > 0 && (
            <span className="text-[11px] text-gray-500">
              ({skippedCount} without valid Plus Code)
            </span>
          )}
          {userLocation && (
            <>
              <span className="text-slate-400" aria-hidden="true">
                &middot;
              </span>
              <span className="font-mono tabular-nums text-[11px] text-blue-700 font-semibold">
                {isTrackingGps ? 'Live GPS' : 'Last GPS'}:{' '}
                {userLocation.plusCode ||
                  `${userLocation.lat.toFixed(4)}, ${userLocation.lng.toFixed(4)}`}
              </span>
            </>
          )}
          {effectiveHeadingDeg !== null && (
            <>
              <span className="text-slate-400" aria-hidden="true">
                &middot;
              </span>
              <span className="inline-flex items-center gap-1 font-mono tabular-nums text-[11px] text-slate-800 font-bold">
                <Compass className="w-3.5 h-3.5 text-blue-600" />
                Heading: {formatCardinalHeading(effectiveHeadingDeg)}
              </span>
            </>
          )}
        </div>

        {/* Status Pin Legend */}
        <div className="flex flex-wrap items-center gap-3.5 text-[11px] font-semibold text-gray-700">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#059669] ring-2 ring-emerald-200 inline-block" />
            Paid ({counts.paid})
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#d97706] ring-2 ring-amber-200 inline-block" />
            Partial ({counts.partial})
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#dc2626] ring-2 ring-red-200 inline-block" />
            Pending ({counts.pending})
          </span>
        </div>
      </div>

      {/* Main Map Canvas + Optional Turn-by-Turn Directions Panel */}
      <div
        className={`grid grid-cols-1 ${
          activeRoute ? 'lg:grid-cols-[1fr_340px]' : ''
        }`}
      >
        <div className="relative w-full h-[460px] sm:h-[560px] bg-slate-100">
          <div ref={mapContainerRef} className="w-full h-full z-10" />

          {/* Top-Right Floating Visual Layer Toggle Switch (Street View vs Satellite View) */}
          <div className="absolute top-3 right-3 z-[450] flex items-center gap-2 px-2.5 py-1.5 bg-white/95 backdrop-blur-xs border border-slate-300 rounded-xl shadow-md">
            <button
              type="button"
              onClick={() => setBaseLayer('street')}
              className={`inline-flex items-center gap-1 text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                baseLayer === 'street'
                  ? 'font-bold text-slate-900'
                  : 'font-medium text-slate-500 hover:text-slate-800'
              }`}
              title="Switch to OpenStreetMap Street View"
            >
              <MapIcon className={`w-3.5 h-3.5 ${baseLayer === 'street' ? 'text-[#374151]' : 'text-slate-400'}`} />
              <span>Street</span>
            </button>

            <button
              type="button"
              role="switch"
              aria-checked={baseLayer === 'satellite'}
              aria-label="Toggle between Street view and Satellite view"
              onClick={() =>
                setBaseLayer((prev) => (prev === 'street' ? 'satellite' : 'street'))
              }
              title={
                baseLayer === 'street'
                  ? 'Switch to Satellite View'
                  : 'Switch to Street View'
              }
              className={`relative inline-flex h-5 w-10 shrink-0 items-center rounded-full border transition-colors cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#374151]/30 ${
                baseLayer === 'satellite'
                  ? 'bg-blue-600 border-blue-700'
                  : 'bg-[#374151] border-slate-700'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                  baseLayer === 'satellite' ? 'translate-x-[20px]' : 'translate-x-0.5'
                }`}
              />
            </button>

            <button
              type="button"
              onClick={() => setBaseLayer('satellite')}
              className={`inline-flex items-center gap-1 text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                baseLayer === 'satellite'
                  ? 'font-bold text-blue-700'
                  : 'font-medium text-slate-500 hover:text-slate-800'
              }`}
              title="Switch to Esri World Imagery Satellite View"
            >
              <Layers className={`w-3.5 h-3.5 ${baseLayer === 'satellite' ? 'text-blue-600' : 'text-slate-400'}`} />
              <span>Satellite</span>
            </button>
          </div>

          {/* Bottom-Left Floating GPS & Routing Action Bar */}
          <div className="absolute bottom-4 left-3 z-[450] flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleLocateMe}
              className={`px-3 py-2 text-xs font-semibold border rounded-lg shadow-md transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                isTrackingGps
                  ? 'bg-blue-600 hover:bg-blue-700 text-white border-blue-700'
                  : 'bg-white/95 hover:bg-white text-slate-900 border-slate-300'
              }`}
              title="Continuously track my live GPS location and heading"
            >
              {isLocating ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Crosshair className={`w-3.5 h-3.5 ${isTrackingGps ? 'text-white' : 'text-blue-600'}`} />
              )}
              <span>
                {isLocating
                  ? 'Locating...'
                  : isTrackingGps
                  ? 'Live GPS On'
                  : 'Locate Me'}
              </span>
            </button>

            {isTrackingGps && !followUser && userLocation && (
              <button
                type="button"
                onClick={handleRecenterUser}
                className="px-3 py-2 text-xs font-semibold bg-white/95 hover:bg-white text-blue-700 border border-blue-300 rounded-lg shadow-md transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                title="Re-center map on my live GPS location"
              >
                <LocateFixed className="w-3.5 h-3.5" />
                <span>Re-center</span>
              </button>
            )}

            {isTrackingGps && (
              <button
                type="button"
                onClick={stopLiveGpsTracking}
                className="px-2.5 py-2 text-xs font-semibold bg-white/95 hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-lg shadow-md transition-colors flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                title="Pause live GPS tracking"
              >
                <span>Stop GPS</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setIsPickingStart((prev) => !prev);
                setMapToast(null);
              }}
              className={`px-3 py-2 text-xs font-semibold border rounded-lg shadow-md transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                isPickingStart
                  ? 'bg-[#374151] text-white border-[#d4af37]'
                  : 'bg-white/95 hover:bg-white text-slate-800 border-slate-300'
              }`}
              title="Click anywhere on the map to set a custom starting point for directions"
            >
              <RouteIcon className="w-3.5 h-3.5" />
              <span>{isPickingStart ? 'Click Map to Set Start...' : 'Pick Start'}</span>
            </button>

            {(activeRoute || customOrigin) && (
              <button
                type="button"
                onClick={handleClearRoute}
                className="px-3 py-2 text-xs font-semibold bg-white/95 hover:bg-red-50 text-red-700 border border-red-200 rounded-lg shadow-md transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                title="Clear active route and start marker"
              >
                <X className="w-3.5 h-3.5" />
                <span>Clear Route</span>
              </button>
            )}
          </div>

          {/* Non-blocking GPS / Routing Toast Banner */}
          {(mapToast || isRouting) && (
            <div className="absolute top-14 left-1/2 -translate-x-1/2 z-[500] w-[92%] max-w-md pointer-events-auto">
              <div
                className={`rounded-xl border shadow-lg px-3.5 py-2.5 text-xs flex items-start justify-between gap-2.5 ${
                  mapToast?.type === 'error'
                    ? 'bg-red-50/95 border-red-300 text-red-900'
                    : mapToast?.type === 'warning'
                    ? 'bg-amber-50/95 border-amber-300 text-amber-950'
                    : 'bg-white/95 border-slate-300 text-slate-800'
                }`}
              >
                <div className="flex items-start gap-2 min-w-0">
                  {isRouting ? (
                    <Loader2 className="w-4 h-4 text-blue-600 animate-spin shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  )}
                  <div className="space-y-1.5">
                    <p className="font-medium leading-snug">
                      {isRouting
                        ? 'Calculating turn-by-turn directions...'
                        : mapToast?.message}
                    </p>
                    {mapToast?.offerFallbackOrigin && (
                      <div className="flex flex-wrap items-center gap-2 pt-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            setIsPickingStart(true);
                            setMapToast({
                              type: 'info',
                              message: 'Click anywhere on the map to set your starting location.'
                            });
                          }}
                          className="px-2.5 py-1 text-[11px] font-semibold bg-white border border-amber-400 text-amber-950 rounded-md hover:bg-amber-100 cursor-pointer"
                        >
                          Pick Start on Map
                        </button>
                        <button
                          type="button"
                          onClick={handleUseFallbackOrigin}
                          className="px-2.5 py-1 text-[11px] font-semibold bg-[#374151] text-white rounded-md hover:bg-[#1f2937] cursor-pointer"
                        >
                          Route from Brikama Center
                        </button>
                      </div>
                    )}
                  </div>
                </div>
                {!isRouting && (
                  <button
                    type="button"
                    onClick={() => setMapToast(null)}
                    className="p-0.5 rounded hover:bg-black/5 shrink-0 cursor-pointer"
                    aria-label="Dismiss message"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Empty State Overlay (No mappable properties) */}
          {mappedProperties.length === 0 && !mapToast && !isRouting && (
            <div className="absolute top-14 left-1/2 -translate-x-1/2 z-[440] w-[92%] max-w-lg pointer-events-auto">
              <div className="bg-white/95 backdrop-blur-xs border border-amber-300 rounded-xl shadow-lg px-4 py-3 flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                <div className="text-xs">
                  <p className="font-bold text-gray-900">
                    No Mappable Google Plus Codes in {zone} Zone
                  </p>
                  <p className="text-gray-600 mt-0.5 leading-relaxed">
                    {hasActiveFilter
                      ? 'None of the properties matching your active search or status filter have a valid Google Plus Code. Try clearing filters or switching to Compact/Detail View.'
                      : `This ${zone} Zone ledger currently has no rows with valid Google Plus Codes. Map remains centered on Greater Banjul / Brikama.`}
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Turn-by-Turn Instructions Side Drawer (Shown when a route is active) */}
        {activeRoute && (
          <aside
            aria-label="Turn-by-turn directions"
            className="border-t lg:border-t-0 lg:border-l border-slate-200 bg-white flex flex-col max-h-[380px] lg:max-h-[560px]"
          >
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                  <Navigation className="w-3.5 h-3.5 text-blue-700 shrink-0" />
                  <span>Turn-by-Turn Directions</span>
                </div>
                <p className="text-[11px] text-slate-600 mt-0.5 truncate">
                  To: <strong className="text-slate-900">{activeRoute.destination.label}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={handleClearRoute}
                className="px-2 py-1 text-[11px] font-semibold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
              >
                Clear Route
              </button>
            </div>

            {/* Live Next Maneuver / Arrival Banner */}
            {(hasArrived || (routeUsesLiveGpsRef.current && activeLiveStep)) && (
              <div
                className={`px-4 py-2.5 border-b text-xs flex items-start gap-2 ${
                  hasArrived
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                    : 'bg-blue-50/90 border-blue-200 text-blue-950'
                }`}
              >
                {hasArrived ? (
                  <>
                    <Flag className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-bold">Arrived at {activeRoute.destination.label}</p>
                      <p className="text-[11px] text-emerald-800">
                        You are within 25 m of the compound coordinates.
                      </p>
                    </div>
                  </>
                ) : activeLiveStep ? (
                  <>
                    <div className="mt-0.5">{renderManeuverIcon(activeLiveStep.maneuverKind)}</div>
                    <div className="min-w-0">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-blue-700 block">
                        Next Move{effectiveHeadingDeg !== null ? ` · Heading ${formatCardinalHeading(effectiveHeadingDeg)}` : ''}
                      </span>
                      <p className="font-bold leading-snug">{activeLiveStep.instruction}</p>
                      {rerouteNotice && (
                        <p className="text-[10.5px] font-semibold text-sky-700 mt-0.5">
                          {rerouteNotice}
                        </p>
                      )}
                    </div>
                  </>
                ) : null}
              </div>
            )}

            {/* Path Progress Legend + Distance, ETA & Origin Summary */}
            <div className="px-4 py-2 border-b border-slate-200 bg-slate-50/70 flex items-center gap-4 text-[10.5px] font-semibold text-slate-700">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-4 h-1.5 rounded-full bg-[#7dd3fc] border border-sky-400 inline-block" />
                Covered Path
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-4 h-1.5 rounded-full bg-[#2563eb] inline-block" />
                Remaining Route
              </span>
            </div>

            <div className="px-4 py-2.5 border-b border-slate-200 bg-white flex items-center justify-between gap-3 text-xs">
              <div>
                <span className="text-[10px] uppercase tracking-wider font-semibold text-slate-500 block">
                  Distance &amp; Est. Drive
                </span>
                <span className="font-mono font-bold tabular-nums text-slate-900">
                  {formatDistance(activeRoute.distanceMeters)} &middot;{' '}
                  {formatDuration(activeRoute.durationSeconds)}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsPickingStart(true);
                  setMapToast({
                    type: 'info',
                    message: 'Click anywhere on the map to change your starting location.'
                  });
                }}
                className="px-2.5 py-1 text-[11px] font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
              >
                Change Start
              </button>
            </div>

            {/* Step-by-Step Instructions List */}
            <ol className="flex-1 overflow-y-auto divide-y divide-slate-100 custom-scrollbar">
              {activeRoute.steps.map((step, idx) => {
                const isSelected = activeStepIndex === idx;
                const isLiveNext = !hasArrived && liveNextStepIndex === idx;
                return (
                  <li key={`${idx}-${step.instruction}`}>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveStepIndex(idx);
                        mapInstanceRef.current?.setView(step.location, 17, {
                          animate: true
                        });
                      }}
                      className={`w-full text-left px-4 py-2.5 flex items-start gap-2.5 transition-colors cursor-pointer ${
                        isLiveNext
                          ? 'bg-blue-50/90 border-l-3 border-l-blue-600'
                          : isSelected
                          ? 'bg-slate-100'
                          : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="mt-0.5">{renderManeuverIcon(step.maneuverKind)}</div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-semibold text-slate-900 leading-snug">
                          {step.instruction}
                        </p>
                        {step.distanceMeters > 0 && (
                          <p className="text-[11px] font-mono tabular-nums text-slate-500 mt-0.5">
                            {formatDistance(step.distanceMeters)}
                            {step.durationSeconds > 0
                              ? ` · ${formatDuration(step.durationSeconds)}`
                              : ''}
                          </p>
                        )}
                      </div>
                    </button>
                  </li>
                );
              })}
            </ol>
          </aside>
        )}
      </div>
    </div>
  );
};
