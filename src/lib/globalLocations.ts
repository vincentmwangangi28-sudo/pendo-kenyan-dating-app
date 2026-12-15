export interface GlobalCountryOption {
  name: string;
  code: string;
  cities: string[];
  defaultCoords: { lat: number; lng: number };
}

export const GLOBAL_COUNTRIES: GlobalCountryOption[] = [
  {
    name: 'Kenya',
    code: 'KE',
    cities: [
      'Nairobi',
      'Mombasa',
      'Kisumu',
      'Nakuru',
      'Eldoret',
      'Thika',
      'Naivasha',
      'Nanyuki',
      'Malindi',
      'Nyeri',
    ],
    defaultCoords: { lat: -1.2921, lng: 36.8219 },
  },
  {
    name: 'Uganda',
    code: 'UG',
    cities: ['Kampala', 'Entebbe', 'Jinja', 'Mbarara'],
    defaultCoords: { lat: 0.3476, lng: 32.5825 },
  },
  {
    name: 'Tanzania',
    code: 'TZ',
    cities: ['Dar es Salaam', 'Arusha', 'Zanzibar', 'Mwanza', 'Dodoma'],
    defaultCoords: { lat: -6.7924, lng: 39.2083 },
  },
  {
    name: 'Rwanda',
    code: 'RW',
    cities: ['Kigali', 'Huye', 'Musanze', 'Rubavu'],
    defaultCoords: { lat: -1.9441, lng: 30.0619 },
  },
  {
    name: 'Nigeria',
    code: 'NG',
    cities: ['Lagos', 'Abuja', 'Port Harcourt', 'Ibadan'],
    defaultCoords: { lat: 6.5244, lng: 3.3792 },
  },
  {
    name: 'South Africa',
    code: 'ZA',
    cities: ['Johannesburg', 'Cape Town', 'Durban', 'Pretoria'],
    defaultCoords: { lat: -26.2041, lng: 28.0473 },
  },
  {
    name: 'United Kingdom',
    code: 'GB',
    cities: ['London', 'Manchester', 'Birmingham', 'Leeds', 'Edinburgh'],
    defaultCoords: { lat: 51.5072, lng: -0.1276 },
  },
  {
    name: 'United States',
    code: 'US',
    cities: ['New York', 'Atlanta', 'Houston', 'Los Angeles', 'Chicago', 'Washington D.C.'],
    defaultCoords: { lat: 40.7128, lng: -74.006 },
  },
  {
    name: 'Canada',
    code: 'CA',
    cities: ['Toronto', 'Vancouver', 'Calgary', 'Ottawa', 'Montreal'],
    defaultCoords: { lat: 43.6532, lng: -79.3832 },
  },
  {
    name: 'United Arab Emirates',
    code: 'AE',
    cities: ['Dubai', 'Abu Dhabi', 'Sharjah'],
    defaultCoords: { lat: 25.2048, lng: 55.2708 },
  },
  {
    name: 'Australia',
    code: 'AU',
    cities: ['Sydney', 'Melbourne', 'Perth', 'Brisbane'],
    defaultCoords: { lat: -33.8688, lng: 151.2093 },
  },
  {
    name: 'Germany',
    code: 'DE',
    cities: ['Berlin', 'Munich', 'Frankfurt', 'Hamburg'],
    defaultCoords: { lat: 52.52, lng: 13.405 },
  },
];

export const CITY_COORDINATE_HINTS: Record<string, { lat: number; lng: number }> = {
  Nairobi: { lat: -1.2921, lng: 36.8219 },
  Mombasa: { lat: -4.0435, lng: 39.6682 },
  Kisumu: { lat: -0.0917, lng: 34.768 },
  Nakuru: { lat: -0.3031, lng: 36.08 },
  Eldoret: { lat: 0.5143, lng: 35.2698 },
  Thika: { lat: -1.0332, lng: 37.0693 },
  Naivasha: { lat: -0.7172, lng: 36.431 },
  Nanyuki: { lat: 0.0062, lng: 37.0725 },
  Malindi: { lat: -3.2192, lng: 40.1169 },
  Nyeri: { lat: -0.4197, lng: 36.9476 },
  Kampala: { lat: 0.3476, lng: 32.5825 },
  Entebbe: { lat: 0.0512, lng: 32.4637 },
  'Dar es Salaam': { lat: -6.7924, lng: 39.2083 },
  Arusha: { lat: -3.3869, lng: 36.683 },
  Zanzibar: { lat: -6.1659, lng: 39.2026 },
  Kigali: { lat: -1.9441, lng: 30.0619 },
  Lagos: { lat: 6.5244, lng: 3.3792 },
  Abuja: { lat: 9.0765, lng: 7.3986 },
  Johannesburg: { lat: -26.2041, lng: 28.0473 },
  'Cape Town': { lat: -33.9249, lng: 18.4241 },
  London: { lat: 51.5072, lng: -0.1276 },
  Manchester: { lat: 53.4808, lng: -2.2426 },
  Birmingham: { lat: 52.4862, lng: -1.8904 },
  'New York': { lat: 40.7128, lng: -74.006 },
  Atlanta: { lat: 33.749, lng: -84.388 },
  Houston: { lat: 29.7604, lng: -95.3698 },
  Toronto: { lat: 43.6532, lng: -79.3832 },
  Vancouver: { lat: 49.2827, lng: -123.1207 },
  Dubai: { lat: 25.2048, lng: 55.2708 },
  Sydney: { lat: -33.8688, lng: 151.2093 },
  Melbourne: { lat: -37.8136, lng: 144.9631 },
  Berlin: { lat: 52.52, lng: 13.405 },
  Munich: { lat: 48.1351, lng: 11.582 },
};

export const GLOBAL_LANGUAGES = [
  'English',
  'Kiswahili',
  'Sheng',
  'French',
  'Luganda',
  'Kinyarwanda',
  'Yoruba',
  'Zulu',
  'Arabic',
  'German',
  'Spanish',
  'Mandarin',
];

export const CONNECTION_INTENTS = [
  'Serious Relationship',
  'Marriage',
  'Companionship',
  'Friendship & Circles',
  'Networking',
] as const;

export const CURATED_PROFILE_PROMPTS: string[] = [
  'My ideal Sunday afternoon looks like...',
  'One boundary or green flag I truly value is...',
  'A city, meal, or tradition that always feels like home...',
  'Outside of work, I lose track of time when I am...',
  'Ask me about...',
  'What authentic connection means to me...',
];

export function inferCountryFromCity(city?: string, explicitCountry?: string): string {
  if (explicitCountry && explicitCountry.trim().length > 0 && explicitCountry !== 'All Countries') {
    return explicitCountry.trim();
  }
  const normalized = (city || '').trim().toLowerCase();
  if (!normalized || normalized === 'all locations' || normalized === 'all') {
    return 'Kenya';
  }
  if (normalized.includes('diaspora')) {
    return 'United Kingdom';
  }
  for (const country of GLOBAL_COUNTRIES) {
    if (normalized === country.name.toLowerCase()) {
      return country.name;
    }
    for (const c of country.cities) {
      if (normalized.includes(c.toLowerCase())) {
        return country.name;
      }
    }
  }
  return 'Kenya';
}

export function getCitiesForCountry(countryName?: string): string[] {
  if (!countryName || countryName === 'All Countries') {
    const allCities = GLOBAL_COUNTRIES.flatMap((c) => c.cities);
    return Array.from(new Set(allCities));
  }
  const found = GLOBAL_COUNTRIES.find(
    (c) => c.name.toLowerCase() === countryName.toLowerCase()
  );
  return found ? found.cities : [];
}

export function getApproximateCoordsForLocation(
  city?: string,
  country?: string
): { lat: number; lng: number } {
  if (city) {
    for (const [key, coords] of Object.entries(CITY_COORDINATE_HINTS)) {
      if (city.toLowerCase().includes(key.toLowerCase())) {
        return coords;
      }
    }
  }
  const resolvedCountry = inferCountryFromCity(city, country);
  const found = GLOBAL_COUNTRIES.find(
    (c) => c.name.toLowerCase() === resolvedCountry.toLowerCase()
  );
  return found ? found.defaultCoords : { lat: -1.2921, lng: 36.8219 };
}
