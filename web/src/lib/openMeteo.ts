import type { CityOption, WeatherSnapshot } from '../types';

export const PRESET_CITIES: CityOption[] = [
  { name: 'Chennai', country: 'India', lat: 13.0827, lon: 80.2707 },
  { name: 'Bengaluru', country: 'India', lat: 12.9716, lon: 77.5946 },
  { name: 'Hyderabad', country: 'India', lat: 17.385, lon: 78.4867 },
  { name: 'Mumbai', country: 'India', lat: 19.076, lon: 72.8777 },
  { name: 'New Delhi', country: 'India', lat: 28.6139, lon: 77.209 },
  { name: 'Coimbatore', country: 'India', lat: 11.0168, lon: 76.9558 },
  { name: 'Madrid', country: 'Spain', lat: 40.4168, lon: -3.7038 },
  { name: 'London', country: 'UK', lat: 51.5072, lon: -0.1276 },
  { name: 'New York', country: 'USA', lat: 40.7128, lon: -74.006 },
];

export async function fetchOpenMeteoSnapshot(city: CityOption): Promise<WeatherSnapshot> {
  const weatherUrl =
    `https://api.open-meteo.com/v1/forecast?latitude=${city.lat}&longitude=${city.lon}` +
    `&hourly=pressure_msl,temperature_2m,relative_humidity_2m&past_days=1&forecast_days=2&timezone=auto`;
  const aqUrl =
    `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${city.lat}&longitude=${city.lon}` +
    `&hourly=pm2_5&forecast_days=1&timezone=auto`;

  try {
    const [wRes, aRes] = await Promise.all([fetch(weatherUrl), fetch(aqUrl)]);
    if (!wRes.ok) throw new Error('Open-Meteo weather failed');
    const wData = await wRes.json();

    const times: string[] = wData.hourly.time;
    const pressures: number[] = wData.hourly.pressure_msl;
    const temps: number[] = wData.hourly.temperature_2m;
    const hums: number[] = wData.hourly.relative_humidity_2m;

    // Pick index closest to current hour (past_days=1 means ~24h is now)
    const nowIdx = Math.min(24, Math.max(0, times.length - 1));
    const pressureNow = Number((pressures[nowIdx] ?? 1013).toFixed(1));
    const pressure6hAgo = Number(pressures[Math.max(0, nowIdx - 6)] ?? pressureNow);
    const pressure24hAgo = Number(pressures[Math.max(0, nowIdx - 24)] ?? pressureNow);

    const delta6h = Number((pressureNow - pressure6hAgo).toFixed(2));
    const delta24h = Number((pressureNow - pressure24hAgo).toFixed(2));

    let pm25 = 24;
    if (aRes.ok) {
      const aData = await aRes.json();
      const pmArr: (number | null)[] = aData?.hourly?.pm2_5 ?? [];
      const firstValid = pmArr.find((v) => typeof v === 'number');
      if (typeof firstValid === 'number') pm25 = Number(firstValid.toFixed(1));
    }

    const hourlySlice = times
      .slice(Math.max(0, nowIdx - 12), Math.min(times.length, nowIdx + 24))
      .map((t, i) => {
        const idx = Math.max(0, nowIdx - 12) + i;
        return {
          time: t.slice(11, 16),
          pressure: Number((pressures[idx] ?? pressureNow).toFixed(1)),
        };
      });

    return {
      city: city.name,
      lat: city.lat,
      lon: city.lon,
      timestamp: new Date().toISOString(),
      pressure_msl: pressureNow,
      pressure_delta_6h: delta6h,
      pressure_delta_24h: delta24h,
      temperature_c: Number((temps[nowIdx] ?? 28).toFixed(1)),
      humidity_pct: Number((hums[nowIdx] ?? 60).toFixed(0)),
      pm2_5: pm25,
      hourly_pressure: hourlySlice,
      source: 'open-meteo',
    };
  } catch {
    // Graceful offline fallback
    const base = 1010.5;
    return {
      city: city.name,
      lat: city.lat,
      lon: city.lon,
      timestamp: new Date().toISOString(),
      pressure_msl: base,
      pressure_delta_6h: -3.2,
      pressure_delta_24h: -6.4,
      temperature_c: 29.5,
      humidity_pct: 68,
      pm2_5: 38.2,
      hourly_pressure: Array.from({ length: 18 }, (_, i) => ({
        time: `${String((i + 6) % 24).padStart(2, '0')}:00`,
        pressure: Number((base + Math.sin(i / 3) * 2.8 - i * 0.2).toFixed(1)),
      })),
      source: 'fallback',
    };
  }
}
