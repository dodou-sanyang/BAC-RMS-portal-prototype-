import { OpenLocationCode } from 'open-location-code';

// Brikama / Greater Banjul reference coordinates for recovering short Plus Codes
export const BAC_REFERENCE_LAT = 13.45;
export const BAC_REFERENCE_LNG = -16.68;

const olc = new OpenLocationCode();

export interface DecodedPlusCode {
  lat: number;
  lng: number;
  fullCode: string;
  originalCode: string;
  wasShort: boolean;
}

/**
 * Validates and decodes a raw Google Plus Code string into latitude/longitude center coordinates.
 * Recovers short codes (e.g. "78XV+VG9") relative to Brikama / Greater Banjul (13.45, -16.68).
 * Returns null if the input is blank or not a valid Plus Code.
 */
export function decodePropertyPlusCode(rawCode?: string | null): DecodedPlusCode | null {
  if (!rawCode) return null;
  const trimmed = String(rawCode).trim().toUpperCase();
  if (!trimmed) return null;

  // Support cells that include trailing locality names like "78XV+VG9, Jabang"
  let candidate = trimmed;
  if (!olc.isValid(candidate)) {
    const firstToken = trimmed.split(/[\s,]+/)[0];
    if (firstToken && olc.isValid(firstToken)) {
      candidate = firstToken;
    } else {
      return null;
    }
  }

  try {
    let fullCode = candidate;
    const wasShort = olc.isShort(candidate);
    if (wasShort) {
      fullCode = olc.recoverNearest(candidate, BAC_REFERENCE_LAT, BAC_REFERENCE_LNG);
    }
    if (!olc.isFull(fullCode)) {
      return null;
    }
    const area = olc.decode(fullCode);
    if (
      !Number.isFinite(area.latitudeCenter) ||
      !Number.isFinite(area.longitudeCenter)
    ) {
      return null;
    }
    return {
      lat: area.latitudeCenter,
      lng: area.longitudeCenter,
      fullCode,
      originalCode: trimmed,
      wasShort
    };
  } catch {
    return null;
  }
}

/**
 * Encodes a latitude/longitude pair into a full 10/11-character Google Plus Code.
 */
export function encodeLatLngToPlusCode(lat: number, lng: number): string {
  try {
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return '';
    return olc.encode(lat, lng);
  } catch {
    return '';
  }
}

