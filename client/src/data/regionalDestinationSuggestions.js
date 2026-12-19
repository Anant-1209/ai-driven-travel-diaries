const REGIONAL_DESTINATIONS = [
  {
    state: 'Karnataka',
    cities: [
      {
        aliases: ['bengaluru', 'bangalore'],
        nearby: ['Mysuru', 'Nandi Hills', 'Shivanasamudra Falls', 'Coorg'],
        circuit: ['Mysuru', 'Coorg', 'Hampi', 'Chikmagalur', 'Gokarna'],
      },
    ],
    circuit: ['Bengaluru', 'Mysuru', 'Coorg', 'Hampi', 'Chikmagalur', 'Gokarna'],
  },
  {
    state: 'Gujarat',
    cities: [
      {
        aliases: ['ahmedabad', 'amdavad'],
        nearby: ['Gandhinagar', 'Modhera Sun Temple', 'Patan'],
        circuit: [
          'Dwarka',
          'Nageshwar Jyotirlinga',
          'Somnath',
          'Girnar',
          'Rann of Kutch',
          'Statue of Unity',
          'Saputara',
        ],
      },
      {
        aliases: ['dwarka'],
        nearby: ['Nageshwar Jyotirlinga', 'Bet Dwarka', 'Shivrajpur Beach', 'Porbandar'],
        circuit: ['Somnath', 'Girnar', 'Rann of Kutch', 'Ahmedabad', 'Statue of Unity', 'Saputara'],
      },
    ],
    circuit: [
      'Ahmedabad',
      'Gandhinagar',
      'Modhera Sun Temple',
      'Patan',
      'Dwarka',
      'Nageshwar Jyotirlinga',
      'Somnath',
      'Girnar',
      'Rann of Kutch',
      'Statue of Unity',
      'Saputara',
    ],
  },
  {
    state: 'Maharashtra',
    cities: [
      {
        aliases: ['pune'],
        nearby: ['Lonavala', 'Bhimashankar', 'Mahabaleshwar', 'Lavasa'],
        circuit: [
          'Mumbai',
          'Nashik',
          'Chhatrapati Sambhajinagar',
          'Ajanta Caves',
          'Ellora Caves',
          'Ganpatipule',
          'Ratnagiri',
          'Tarkarli',
          'Kolhapur',
        ],
      },
      {
        aliases: ['mumbai', 'bombay'],
        nearby: ['Alibaug', 'Matheran', 'Lonavala'],
        circuit: [
          'Pune',
          'Mahabaleshwar',
          'Nashik',
          'Chhatrapati Sambhajinagar',
          'Ajanta Caves',
          'Ellora Caves',
          'Ganpatipule',
          'Ratnagiri',
          'Tarkarli',
          'Kolhapur',
        ],
      },
    ],
    circuit: [
      'Pune',
      'Mumbai',
      'Lonavala',
      'Bhimashankar',
      'Mahabaleshwar',
      'Nashik',
      'Chhatrapati Sambhajinagar',
      'Ajanta Caves',
      'Ellora Caves',
      'Ganpatipule',
      'Ratnagiri',
      'Tarkarli',
      'Kolhapur',
    ],
  },
  {
    state: 'Himachal Pradesh',
    aliases: ['himachal', 'himachal pradesh'],
    cities: [
      {
        aliases: ['shimla', 'simla'],
        nearby: ['Kufri', 'Narkanda', 'Chail', 'Mashobra'],
        circuit: ['Manali', 'Spiti Valley', 'Dharamshala', 'McLeod Ganj', 'Dalhousie', 'Kasauli'],
      },
      {
        aliases: ['manali'],
        nearby: ['Solang Valley', 'Naggar', 'Manikaran', 'Kasol'],
        circuit: ['Shimla', 'Spiti Valley', 'Dharamshala', 'McLeod Ganj', 'Dalhousie', 'Kasauli'],
      },
      {
        aliases: ['dharamshala', 'mcleod ganj', 'mcleodganj'],
        nearby: ['McLeod Ganj', 'Triund', 'Kangra Fort', 'Palampur'],
        circuit: ['Shimla', 'Manali', 'Spiti Valley', 'Dalhousie', 'Kasauli', 'Chamba'],
      },
      {
        aliases: ['spiti', 'spiti valley'],
        nearby: ['Kaza', 'Key Monastery', 'Kibber', 'Langza'],
        circuit: ['Manali', 'Shimla', 'Dharamshala', 'McLeod Ganj', 'Dalhousie'],
      },
    ],
    circuit: ['Shimla', 'Manali', 'Spiti Valley', 'Dharamshala', 'McLeod Ganj', 'Dalhousie', 'Kasauli'],
  },
  {
    state: 'Uttarakhand',
    aliases: ['uttarakhand', 'uttaranchal'],
    cities: [
      {
        aliases: ['nainital', 'naini tal'],
        nearby: ['Bhimtal', 'Sattal', 'Naukuchiatal', 'Mukteshwar', 'Ranikhet'],
        circuit: ['Mussoorie', 'Rishikesh', 'Haridwar', 'Auli', 'Kedarnath', 'Badrinath', 'Jim Corbett National Park'],
      },
      {
        aliases: ['mussoorie'],
        nearby: ['Landour', 'Dhanaulti', 'Kempty Falls'],
        circuit: ['Nainital', 'Rishikesh', 'Haridwar', 'Auli', 'Kedarnath', 'Badrinath', 'Jim Corbett National Park'],
      },
      {
        aliases: ['rishikesh'],
        nearby: ['Haridwar', 'Shivpuri', 'Neelkanth Mahadev Temple'],
        circuit: ['Mussoorie', 'Nainital', 'Auli', 'Kedarnath', 'Badrinath', 'Jim Corbett National Park'],
      },
      {
        aliases: ['auli'],
        nearby: ['Joshimath', 'Badrinath', 'Valley of Flowers'],
        circuit: ['Nainital', 'Mussoorie', 'Rishikesh', 'Haridwar', 'Kedarnath'],
      },
    ],
    circuit: ['Nainital', 'Mussoorie', 'Rishikesh', 'Haridwar', 'Auli', 'Kedarnath', 'Badrinath', 'Jim Corbett National Park'],
  },
];

export function getRegionalDestinationSuggestions(searchTerm, state = '') {
  const query = searchTerm.trim().toLowerCase();
  const cityMatch = REGIONAL_DESTINATIONS.find((region) =>
    region.cities.some((city) => city.aliases.some((alias) => query.includes(alias)))
  );
  const matchedRegion = cityMatch || REGIONAL_DESTINATIONS.find((region) =>
    region.state.toLowerCase() === state.trim().toLowerCase()
  ) || REGIONAL_DESTINATIONS.find((region) =>
    region.state.toLowerCase() === query ||
    region.aliases?.some((alias) => query === alias || query.includes(alias))
  );

  if (!matchedRegion) return null;

  const matchedCity = matchedRegion.cities.find((city) =>
    city.aliases.some((alias) => query.includes(alias))
  );

  return {
    state: matchedRegion.state,
    city: matchedCity?.aliases[0] || null,
    nearby: matchedCity?.nearby || [],
    circuit: matchedCity?.circuit || matchedRegion.circuit,
  };
}
