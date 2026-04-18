/**
 * eta.js — ETA-based vendor ranking utilities
 *
 * System design:
 *  - Each vendor manages their own delivery boys
 *  - The platform ONLY estimates delivery time and ranks vendors
 *  - No delivery partner assignment happens here
 */

const EARTH_RADIUS_KM = 6371;

const DELIVERY_SPEED_PROCESSING_TIME = {
  fast: 5,    // mins
  medium: 10, // mins
  slow: 15,   // mins
};

const TRAVEL_TIME_PER_KM = 3; // minutes per km

/**
 * Calculates the great-circle distance between two GPS coordinates
 * using the Haversine formula.
 *
 * @param {number} lat1 - Latitude of point 1 (degrees)
 * @param {number} lon1 - Longitude of point 1 (degrees)
 * @param {number} lat2 - Latitude of point 2 (degrees)
 * @param {number} lon2 - Longitude of point 2 (degrees)
 * @returns {number} Distance in kilometers (rounded to 2 decimal places)
 */
export function getDistance(lat1, lon1, lat2, lon2) {
  const toRad = (deg) => (deg * Math.PI) / 180;

  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const distanceKm = EARTH_RADIUS_KM * c;

  return Math.round(distanceKm * 100) / 100;
}

/**
 * Calculates ETA in minutes for a vendor given distance and their delivery speed.
 *
 * Formula:
 *   travelTime = distance (km) × 3 (min/km)
 *   processingTime = speed-based constant (fast=5, medium=10, slow=15)
 *   ETA = travelTime + processingTime
 *
 * @param {number} distanceKm - Distance in km from buyer to vendor
 * @param {"fast"|"medium"|"slow"} deliverySpeed - Vendor's declared delivery speed
 * @returns {number} ETA in minutes (rounded up to nearest integer)
 */
export function calculateETA(distanceKm, deliverySpeed) {
  const processingTime =
    DELIVERY_SPEED_PROCESSING_TIME[deliverySpeed] ??
    DELIVERY_SPEED_PROCESSING_TIME.medium;

  const travelTime = distanceKm * TRAVEL_TIME_PER_KM;
  const etaMinutes = travelTime + processingTime;

  return Math.ceil(etaMinutes);
}

/**
 * Returns a delivery tag based on computed ETA.
 *
 * @param {number} etaMinutes
 * @returns {"Express"|"Fast"|"Standard"}
 */
export function getDeliveryTag(etaMinutes) {
  if (etaMinutes <= 15) return "Express";
  if (etaMinutes <= 30) return "Fast";
  return "Standard";
}
