// Modelos que más se ven en México, por marca: para proponerlos cuando el número de serie no dice cuál es. Sin imports.
const LISTA: Record<string, string> = {
  BYD: 'Dolphin, Dolphin Mini, Seal, Song Plus, Song Pro, King, Shark, Yuan Pro, Han, Tang',
  Chevrolet: 'Aveo, Onix, Groove, Tracker, Captiva, Equinox, Equinox EV, Blazer, Blazer EV, Traverse, Tahoe, Suburban, Silverado, Cheyenne, S10 Max, Colorado, Montana, Tornado Van, Trax, Cavalier, Beat, Spark, Aveo Sedán, Aveo Hatchback',
  Chirey: 'Tiggo 2 Pro, Tiggo 4 Pro, Tiggo 7 Pro, Tiggo 8 Pro, Arrizo 8',
  Ford: 'Ranger, F-150, Lobo, Escape, Explorer, Bronco Sport, Bronco, Maverick, Territory, Transit, Expedition, Figo, EcoSport, Mustang, Edge',
  GAC: 'GS3, GS4, GS8, Emkoo, Emzoom, Aion Y',
  Honda: 'CR-V, HR-V, Civic, City, BR-V, Accord, Pilot, Odyssey, Fit',
  Hyundai: 'Creta, Tucson, Grand i10, Accent, Santa Fe, Elantra, Venue, Palisade',
  Kia: 'Rio, Forte, K3, K4, Sportage, Seltos, Sonet, Soul, Sorento, Niro, Telluride, EV6',
  Mazda: '3, 2, CX-3, CX-30, CX-5, CX-50, CX-70, CX-90, CX-9, 6, MX-5',
  MG: 'MG5, ZS, HS, GT, RX5, MG3, One, MG4',
  Mitsubishi: 'L200, Outlander, Xpander, Mirage, Eclipse Cross, Montero Sport',
  Nissan: 'Versa, March, Sentra, Kicks, X-Trail, NP300, Frontier, Altima, Pathfinder, Urvan, V-Drive, Murano, Note',
  Peugeot: '2008, 3008, 5008, 208, 301, Partner, Rifter',
  Renault: 'Kwid, Duster, Oroch, Koleos, Stepway, Logan, Captur, Kangoo',
  SEAT: 'Ibiza, Arona, Ateca, León, Tarraco',
  Suzuki: 'Swift, Vitara, Jimny, Ertiga, Ignis, Baleno, S-Cross, Fronx, Ciaz',
  Toyota: 'Corolla, Yaris, Hilux, RAV4, Corolla Cross, Raize, Avanza, Tacoma, Camry, Prius, Hiace, Sienna, Highlander, Tundra, C-HR, Yaris Sedán',
  Volkswagen: 'Jetta, Vento, Virtus, Polo, Taos, Tiguan, T-Cross, Nivus, Saveiro, Teramont, Golf, Gol, Amarok, Cross Sport',
};

export const modelosDe = (marca: string | null | undefined): string[] => {
  const m = (marca ?? '').trim().toLowerCase();
  const clave = Object.keys(LISTA).find((k) => k.toLowerCase() === m);
  return clave ? LISTA[clave].split(', ') : [];
};
