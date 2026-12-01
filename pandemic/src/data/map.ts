export const DISEASES = ['blue', 'yellow', 'black', 'red'] as const;
export type Disease = (typeof DISEASES)[number];

export interface CityDef {
  readonly id: string;
  readonly name: string;
  readonly color: Disease;
  readonly lon: number;
  readonly lat: number;
}

const C = <I extends string>(id: I, name: string, color: Disease, lon: number, lat: number) => ({ id, name, color, lon, lat }) as const;

export const CITIES = [
  C('sanFrancisco', 'San Francisco', 'blue', -122.4, 37.8),
  C('chicago', 'Chicago', 'blue', -87.6, 41.9),
  C('montreal', 'Montreal', 'blue', -73.6, 45.5),
  C('newYork', 'New York', 'blue', -74, 40.7),
  C('washington', 'Washington', 'blue', -77, 38.9),
  C('atlanta', 'Atlanta', 'blue', -84.4, 33.7),
  C('madrid', 'Madrid', 'blue', -3.7, 40.4),
  C('london', 'London', 'blue', -0.1, 51.5),
  C('paris', 'Paris', 'blue', 2.4, 48.9),
  C('essen', 'Essen', 'blue', 7, 51.5),
  C('milan', 'Milan', 'blue', 9.2, 45.5),
  C('stPetersburg', 'St. Petersburg', 'blue', 30.3, 59.9),
  C('losAngeles', 'Los Angeles', 'yellow', -118.2, 34),
  C('mexicoCity', 'Mexico City', 'yellow', -99.1, 19.4),
  C('miami', 'Miami', 'yellow', -80.2, 25.8),
  C('bogota', 'Bogota', 'yellow', -74.1, 4.7),
  C('lima', 'Lima', 'yellow', -77, -12),
  C('santiago', 'Santiago', 'yellow', -70.7, -33.4),
  C('buenosAires', 'Buenos Aires', 'yellow', -58.4, -34.6),
  C('saoPaulo', 'Sao Paulo', 'yellow', -46.6, -23.5),
  C('lagos', 'Lagos', 'yellow', 3.4, 6.5),
  C('khartoum', 'Khartoum', 'yellow', 32.5, 15.6),
  C('kinshasa', 'Kinshasa', 'yellow', 15.3, -4.3),
  C('johannesburg', 'Johannesburg', 'yellow', 28, -26.2),
  C('algiers', 'Algiers', 'black', 3, 36.8),
  C('cairo', 'Cairo', 'black', 31.2, 30),
  C('istanbul', 'Istanbul', 'black', 29, 41),
  C('moscow', 'Moscow', 'black', 37.6, 55.8),
  C('baghdad', 'Baghdad', 'black', 44.4, 33.3),
  C('riyadh', 'Riyadh', 'black', 46.7, 24.7),
  C('tehran', 'Tehran', 'black', 51.4, 35.7),
  C('karachi', 'Karachi', 'black', 67, 24.9),
  C('mumbai', 'Mumbai', 'black', 72.9, 19),
  C('delhi', 'Delhi', 'black', 77.2, 28.6),
  C('chennai', 'Chennai', 'black', 80.3, 13.1),
  C('kolkata', 'Kolkata', 'black', 88.4, 22.6),
  C('bangkok', 'Bangkok', 'red', 100.5, 13.8),
  C('jakarta', 'Jakarta', 'red', 106.8, -6.2),
  C('hoChiMinhCity', 'Ho Chi Minh City', 'red', 106.7, 10.8),
  C('hongKong', 'Hong Kong', 'red', 114.2, 22.3),
  C('shanghai', 'Shanghai', 'red', 121.5, 31.2),
  C('beijing', 'Beijing', 'red', 116.4, 39.9),
  C('seoul', 'Seoul', 'red', 127, 37.6),
  C('tokyo', 'Tokyo', 'red', 139.7, 35.7),
  C('osaka', 'Osaka', 'red', 135.5, 34.7),
  C('taipei', 'Taipei', 'red', 121.5, 25),
  C('manila', 'Manila', 'red', 121, 14.6),
  C('sydney', 'Sydney', 'red', 151.2, -33.9),
] as const;

export type CityId = (typeof CITIES)[number]['id'];

export const CITY_BY_ID: Readonly<Record<CityId, CityDef>> = Object.fromEntries(CITIES.map((c) => [c.id, c])) as Record<CityId, CityDef>;

const EDGE_LIST: ReadonlyArray<readonly [CityId, CityId]> = [
  ['sanFrancisco', 'tokyo'], ['sanFrancisco', 'manila'], ['sanFrancisco', 'chicago'], ['sanFrancisco', 'losAngeles'],
  ['chicago', 'losAngeles'], ['chicago', 'mexicoCity'], ['chicago', 'atlanta'], ['chicago', 'montreal'],
  ['montreal', 'washington'], ['montreal', 'newYork'],
  ['newYork', 'washington'], ['newYork', 'london'], ['newYork', 'madrid'],
  ['washington', 'atlanta'], ['washington', 'miami'],
  ['atlanta', 'miami'],
  ['losAngeles', 'mexicoCity'], ['losAngeles', 'sydney'],
  ['mexicoCity', 'miami'], ['mexicoCity', 'bogota'], ['mexicoCity', 'lima'],
  ['miami', 'bogota'],
  ['bogota', 'lima'], ['bogota', 'saoPaulo'], ['bogota', 'buenosAires'],
  ['lima', 'santiago'],
  ['buenosAires', 'saoPaulo'],
  ['saoPaulo', 'madrid'], ['saoPaulo', 'lagos'],
  ['lagos', 'khartoum'], ['lagos', 'kinshasa'],
  ['kinshasa', 'khartoum'], ['kinshasa', 'johannesburg'],
  ['khartoum', 'cairo'], ['khartoum', 'johannesburg'],
  ['london', 'madrid'], ['london', 'paris'], ['london', 'essen'],
  ['madrid', 'paris'], ['madrid', 'algiers'],
  ['paris', 'essen'], ['paris', 'milan'], ['paris', 'algiers'],
  ['essen', 'milan'], ['essen', 'stPetersburg'],
  ['milan', 'istanbul'],
  ['stPetersburg', 'istanbul'], ['stPetersburg', 'moscow'],
  ['algiers', 'istanbul'], ['algiers', 'cairo'],
  ['cairo', 'istanbul'], ['cairo', 'baghdad'], ['cairo', 'riyadh'],
  ['istanbul', 'moscow'], ['istanbul', 'baghdad'],
  ['moscow', 'tehran'],
  ['baghdad', 'riyadh'], ['baghdad', 'karachi'], ['baghdad', 'tehran'],
  ['riyadh', 'karachi'],
  ['tehran', 'karachi'], ['tehran', 'delhi'],
  ['karachi', 'mumbai'], ['karachi', 'delhi'],
  ['mumbai', 'delhi'], ['mumbai', 'chennai'],
  ['delhi', 'chennai'], ['delhi', 'kolkata'],
  ['chennai', 'kolkata'], ['chennai', 'bangkok'], ['chennai', 'jakarta'],
  ['kolkata', 'bangkok'], ['kolkata', 'hongKong'],
  ['bangkok', 'hongKong'], ['bangkok', 'hoChiMinhCity'], ['bangkok', 'jakarta'],
  ['jakarta', 'hoChiMinhCity'], ['jakarta', 'sydney'],
  ['hoChiMinhCity', 'hongKong'], ['hoChiMinhCity', 'manila'],
  ['hongKong', 'manila'], ['hongKong', 'taipei'], ['hongKong', 'shanghai'],
  ['shanghai', 'beijing'], ['shanghai', 'taipei'], ['shanghai', 'seoul'], ['shanghai', 'tokyo'],
  ['beijing', 'seoul'],
  ['seoul', 'tokyo'],
  ['tokyo', 'osaka'],
  ['osaka', 'taipei'],
  ['taipei', 'manila'],
  ['manila', 'sydney'],
];

export const EDGES = EDGE_LIST;

export const NEIGHBORS: Readonly<Record<CityId, readonly CityId[]>> = (() => {
  const m = Object.fromEntries(CITIES.map((c) => [c.id, [] as CityId[]])) as Record<CityId, CityId[]>;
  for (const [a, b] of EDGE_LIST) {
    m[a].push(b);
    m[b].push(a);
  }
  return m;
})();

export const START_CITY: CityId = 'atlanta';

export const isAdjacent = (a: CityId, b: CityId): boolean => NEIGHBORS[a].includes(b);

export const edgeKey = (a: CityId, b: CityId): string => (a < b ? `${a}|${b}` : `${b}|${a}`);

/** True when the drawn line should wrap around the map edge (Pacific). */
export const edgeWraps = (a: CityId, b: CityId): boolean => Math.abs(CITY_BY_ID[a].lon - CITY_BY_ID[b].lon) > 180;

/** Region grouping used by legacy scars (PTSD "region you gained this scar"). Provisional: one region per continent block. */
export type Region = 'northAmerica' | 'southAmerica' | 'europe' | 'africa' | 'middleEast' | 'asia' | 'pacificRim';
