import { SHOP_INFO } from './shop-info';

export type ShippingQuote = {
  address: string;
  matchedAddress: string;
  distanceKm: number;
  shippingFee: number;
  freeRadiusKm: 5;
  feePerExtraKm: 5000;
};

const cache = new Map<string, { at: number; quote: ShippingQuote }>();
const CACHE_MS = 10 * 60_000;

function normalizeAddress(address: string): string {
  return address.trim().replace(/\s+/g, ' ');
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const rad = (x: number) => (x * Math.PI) / 180;
  const dLat = rad(lat2 - lat1);
  const dLon = rad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2
    + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(a));
}

export function shippingFeeForDistance(distanceKm: number): number {
  if (distanceKm <= 5) return 0;
  return Math.ceil(distanceKm - 5) * 5000;
}

async function geocode(address: string): Promise<{ lat: number; lon: number; displayName: string }> {
  const query = /hà nội|ha noi|việt nam|viet nam/i.test(address)
    ? address
    : `${address}, Hà Nội, Việt Nam`;
  const params = new URLSearchParams({
    q: query,
    format: 'jsonv2',
    limit: '5',
    countrycodes: 'vn',
    addressdetails: '1',
    'accept-language': 'vi',
    viewbox: '105.55,21.35,106.05,20.85',
    bounded: '0',
  });
  const res = await fetch(`https://nominatim.openstreetmap.org/search?${params.toString()}`, {
    headers: {
      'User-Agent': 'GocQua/1.0 (shipping quote; https://vuon-ep-fruit-shop.vercel.app)',
      Referer: 'https://vuon-ep-fruit-shop.vercel.app/',
    },
    cache: 'no-store',
  });
  if (!res.ok) throw new Error('Không tra được địa chỉ lúc này.');
  const rows = await res.json() as Array<{ lat?: string; lon?: string; display_name?: string }>;
  const row = rows.find((x) => {
    const lat = Number(x.lat);
    const lon = Number(x.lon);
    return Number.isFinite(lat) && Number.isFinite(lon)
      && lat >= 20.85 && lat <= 21.35 && lon >= 105.55 && lon <= 106.05;
  });
  if (!row) {
    throw new Error('Chưa tìm thấy địa chỉ giao hàng ở Hà Nội. Bạn nhập thêm số nhà, đường, phường/quận nhé.');
  }
  return {
    lat: Number(row.lat),
    lon: Number(row.lon),
    displayName: row.display_name || address,
  };
}

async function roadDistanceKm(lat: number, lon: number): Promise<number> {
  const straight = haversineKm(SHOP_INFO.latitude, SHOP_INFO.longitude, lat, lon);
  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${SHOP_INFO.longitude},${SHOP_INFO.latitude};${lon},${lat}?overview=false`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'GocQua/1.0 (shipping quote)' },
      cache: 'no-store',
    });
    if (!res.ok) throw new Error('route failed');
    const data = await res.json() as { routes?: Array<{ distance?: number }> };
    const meters = data.routes?.[0]?.distance;
    if (!meters || !Number.isFinite(meters)) throw new Error('route missing');
    return meters / 1000;
  } catch {
    // Ước lượng đường đi khi dịch vụ chỉ đường tạm lỗi.
    return straight * 1.25;
  }
}

export async function quoteShipping(rawAddress: string): Promise<ShippingQuote> {
  const address = normalizeAddress(rawAddress || '');
  if (address.length < 8 || address.length > 240) {
    throw new Error('Bạn nhập địa chỉ giao hàng chi tiết hơn để shop tính phí ship nhé.');
  }
  const key = address.toLocaleLowerCase('vi-VN');
  const cached = cache.get(key);
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.quote;

  const place = await geocode(address);
  const distanceKm = Math.round((await roadDistanceKm(place.lat, place.lon)) * 100) / 100;
  const quote: ShippingQuote = {
    address,
    matchedAddress: place.displayName,
    distanceKm,
    shippingFee: shippingFeeForDistance(distanceKm),
    freeRadiusKm: 5,
    feePerExtraKm: 5000,
  };
  cache.set(key, { at: Date.now(), quote });
  return quote;
}
