// Islands too small for the coastline the territories are cut from, in map units. They belong to a territory and take
// its colour, and clicking one picks it, but nothing is built or stationed there. Outlines: Natural Earth 1:10m.
// `at`: under it, where its name goes (`above`: the flat map writes it over the island, clear of the next name).
// Those marked `grown` are drawn larger than they are: at true size they would be less than a pixel.
export interface Islet { of: string; name: [string, string, string, string]; at: [number, number]; above?: number; span: number; grown?: true; rings: [number, number][][] }
export const isletPath = (i: Islet) => i.rings.map((r) => 'M' + r.map((p) => p.join()).join('L') + 'Z').join('');
export const ISLETS: Islet[] = [
  { of: 'South Korea', name: ['Jeju', '제주도', 'Чеджудо', '济州岛'], at: [1773.7, 269], span: 10, rings: [[[1775.68,267.13],[1775.7,267.23],[1775.59,267.29],[1775.63,267.38],[1775.61,267.44],[1775.55,267.53],[1775.25,267.76],[1775.09,268.01],[1775.05,268.14],[1774.84,268.17],[1774.45,268.32],[1773.65,268.56],[1773.13,268.58],[1772.57,268.57],[1771.83,268.64],[1771.62,268.81],[1771.38,268.59],[1771.03,268.39],[1771.08,267.95],[1771.23,267.75],[1771.62,267.38],[1771.85,267.21],[1772.76,266.99],[1773.5,266.83],[1773.99,266.7],[1774.75,266.61],[1775.01,266.74],[1775.4,266.89],[1775.53,267.14],[1775.61,267.18]]] },
  { of: 'South Korea', name: ['Ulleungdo', '울릉도', 'Уллындо', '郁陵岛'], at: [1799.2, 244.2], above: 241.9, span: 8, grown: true, rings: [[[1799.64,242.47],[1799.85,242.59],[1799.85,242.9],[1799.72,243.24],[1799.55,243.46],[1799.33,243.57],[1799.03,243.5],[1798.73,243.36],[1798.56,243.18],[1798.47,242.94],[1798.56,242.75],[1798.77,242.63],[1799.2,242.57],[1799.51,242.49]]] },
  { of: 'South Korea', name: ['Dokdo', '독도', 'Токто', '独岛'], at: [1805.2, 245.7], span: 7, grown: true, rings: [[[1806.02,244.62],[1805.85,244.86],[1805.62,245.02],[1805.31,244.95],[1805.28,244.62],[1805.42,244.41],[1805.62,244.2],[1805.87,244.35]], [[1805.1,244.5],[1805.03,244.83],[1804.72,244.85],[1804.42,244.81],[1804.24,244.5],[1804.47,244.23],[1804.72,244.17],[1805.02,244.19]]] },
];
