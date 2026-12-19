const curatedDestinations = [
  {
    aliases: ['mumbai', 'bombay'],
    places: [
      ['Gateway of India', "Historic waterfront arch and one of Mumbai's best-known landmarks.", 18.922, 72.834],
      ['Chhatrapati Shivaji Maharaj Terminus', 'UNESCO-listed Victorian Gothic railway terminus in the heart of South Mumbai.', 18.9398, 72.8355],
      ['Elephanta Caves', 'Island cave temples known for monumental rock-cut sculpture.', 18.9633, 72.9315],
      ['Marine Drive', 'Curving seafront promenade along Back Bay.', 18.944, 72.823],
      ['Haji Ali Dargah', 'Mosque and tomb on an islet off the Worli coast.', 18.9827, 72.8089],
      ['Shree Siddhivinayak Temple', 'Prominent Ganesh temple in Prabhadevi.', 19.0168, 72.8306],
      ['Bandra Fort', 'Seaside fort and viewpoint overlooking Mahim Bay.', 19.043, 72.819],
      ['Juhu Beach', "Popular urban beach on Mumbai's western shoreline.", 19.0988, 72.8267],
      ['Sanjay Gandhi National Park', "Large protected green space on Mumbai's northern edge.", 19.2147, 72.9106],
      ['Kanheri Caves', 'Buddhist rock-cut caves within Sanjay Gandhi National Park.', 19.2068, 72.9071],
      ['Alibaug', 'Coastal town and beach destination across Mumbai Harbour.', 18.6414, 72.8722],
      ['Matheran', 'Pedestrian hill station in the Western Ghats.', 18.9887, 73.271],
      ['Lonavala', 'Sahyadri hill station known for forts, viewpoints, and monsoon scenery.', 18.7546, 73.4062],
      ['Nashik', 'Historic city and pilgrimage centre in northern Maharashtra.', 19.9975, 73.7898],
      ['Pune', 'Maharashtra city known for Maratha history, museums, and nearby hill forts.', 18.5204, 73.8567],
    ],
  },
  {
    aliases: ['pune'],
    places: [
      ['Shaniwar Wada', 'Historic Peshwa fortification in central Pune.', 18.5196, 73.8553],
      ['Shreemant Dagdusheth Halwai Ganpati Mandir', 'Well-known Ganesh temple in central Pune.', 18.5164, 73.8561],
      ['Aga Khan Palace', "Historic palace associated with India's independence movement.", 18.5523, 73.9015],
      ['Sinhagad Fort', 'Hilltop fort with views of the Sahyadri range.', 18.366, 73.755],
      ['Pataleshwar Cave Temple', 'Rock-cut cave temple in the city centre.', 18.525, 73.849],
      ['Raja Dinkar Kelkar Museum', 'Museum of Indian decorative arts and historic objects.', 18.509, 73.854],
      ['Parvati Hill', 'Hilltop temple complex and viewpoint over Pune.', 18.496, 73.849],
      ['Lal Mahal', 'Reconstructed historic palace in central Pune.', 18.5194, 73.8567],
      ['Lonavala', 'Sahyadri hill station known for forts, viewpoints, and monsoon scenery.', 18.7546, 73.4062],
      ['Bhimashankar Temple and Wildlife Sanctuary', 'Jyotirlinga pilgrimage site surrounded by Western Ghats forest.', 19.0728, 73.5357],
      ['Mahabaleshwar', 'Western Ghats hill station known for viewpoints and strawberry farms.', 17.9307, 73.6477],
      ['Mumbai', 'Major coastal metropolis with historic districts and waterfront landmarks.', 19.076, 72.8777],
    ],
  },
  {
    aliases: ['dwarka'],
    places: [
      ['Dwarkadhish Temple', 'Major Krishna temple and pilgrimage site in Dwarka.', 22.2376, 68.9674],
      ['Rukmini Devi Temple', 'Historic temple dedicated to Rukmini on the edge of Dwarka.', 22.2573, 68.9675],
      ['Gomti Ghat', 'Sacred riverfront ghats beside Dwarkadhish Temple.', 22.2398, 68.9679],
      ['Nageshwar Jyotirlinga Temple', 'Important Shiva pilgrimage temple outside Dwarka.', 22.335, 68.968],
      ['Bet Dwarka', 'Island pilgrimage destination reached from the Okha coast.', 22.462, 69.082],
      ['Shivrajpur Beach', 'Coastal beach near Dwarka known for its clear water.', 22.335, 68.989],
      ['Bhadkeshwar Mahadev Temple', 'Seaside Shiva temple on a rocky headland.', 22.2398, 68.943],
      ['Somnath Temple', 'Major pilgrimage temple on the Saurashtra coast.', 20.888, 70.401],
      ['Porbandar', 'Coastal city known for its historic waterfront and Kirti Mandir.', 21.6417, 69.6293],
    ],
  },
];

const normalize = (value) =>
  value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

export const getCuratedPlaces = (destination, area) => {
  const query = normalize(destination);
  const match = curatedDestinations.find(({ aliases }) =>
    aliases.some((alias) => query === alias || query.startsWith(`${alias} `) || query.startsWith(`${alias},`))
  );
  if (!match) return [];

  return match.places.map(([name, description, lat, lon], index) => ({
    id: `curated:${normalize(match.aliases[0])}:${index}`,
    name,
    address: '',
    categories: ['tourism', 'tourism.attraction'],
    type: 'Curated must-see',
    popularity: null,
    lat,
    lon,
    distanceKm: Math.round(getDistanceKm(area.lat, area.lon, lat, lon) * 10) / 10,
    source: 'Travel Diaries curated',
    curatedDescription: description,
  }));
};

export const getDistanceKm = (lat1, lon1, lat2, lon2) => {
  const radians = (degrees) => (degrees * Math.PI) / 180;
  const dLat = radians(lat2 - lat1);
  const dLon = radians(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(radians(lat1)) * Math.cos(radians(lat2)) * Math.sin(dLon / 2) ** 2;
  const boundedA = Math.min(1, Math.max(0, a));
  return 6371 * 2 * Math.atan2(Math.sqrt(boundedA), Math.sqrt(1 - boundedA));
};
