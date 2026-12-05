// Puulaji- ja väripresetit. Tiheydet ovat suuntaa antavia (n. 12 % kosteudessa).

export const SPECIES = {
  pine: {
    id: 'pine',
    label: 'Mänty',
    speciesName: 'mänty',
    density: 460,
    wall: '#d4a064',
    trim: '#ecd6ac',
    door: '#6b4a2f',
    deck: '#c99d62',
    roof: '#3b3e42',
  },
  spruce: {
    id: 'spruce',
    label: 'Kuusi',
    speciesName: 'kuusi',
    density: 420,
    wall: '#e6cb98',
    trim: '#f4e8cb',
    door: '#8a6a45',
    deck: '#d6b57f',
    roof: '#44403d',
  },
  tar: {
    id: 'tar',
    label: 'Tervattu',
    speciesName: 'mänty (tervattu)',
    density: 460,
    wall: '#3d2d23',
    trim: '#2b2019',
    door: '#233a2e',
    deck: '#54402f',
    roof: '#25272a',
  },
  red: {
    id: 'red',
    label: 'Punamulta',
    speciesName: 'kuusi (punamultamaalattu)',
    density: 420,
    wall: '#9c3527',
    trim: '#f5f1e7',
    door: '#eee8da',
    deck: '#8b7562',
    roof: '#33363a',
  },
  grey: {
    id: 'grey',
    label: 'Harmaa',
    speciesName: 'mänty (harmaantunut)',
    density: 460,
    wall: '#8f8c84',
    trim: '#cbc8bf',
    door: '#4a5154',
    deck: '#8d887c',
    roof: '#4d5256',
  },
  white: {
    id: 'white',
    label: 'Valkoinen',
    speciesName: 'kuusi (valkoinen)',
    density: 420,
    wall: '#ece8dd',
    trim: '#ffffff',
    door: '#4f697b',
    deck: '#c3b7a3',
    roof: '#3a4046',
  },
};

export const SPECIES_ORDER = ['pine', 'spruce', 'tar', 'red', 'grey', 'white'];

export const ROOFS = {
  gable: { id: 'gable', label: 'Harjakatto' },
  shed: { id: 'shed', label: 'Pulpettikatto' },
  hip: { id: 'hip', label: 'Aumakatto' },
};

export const WALLS = {
  log: { id: 'log', label: 'Hirsi' },
  frame: { id: 'frame', label: 'Rankarunko' },
};

// Mallipohjat: asettavat kaikki suunnitteluparametrit (kellonaikaa ei kosketa)
export const TEMPLATES = [
  {
    id: 'sauna',
    label: 'Saunamökki',
    values: { length: 5, width: 4, wallHeight: 2.5, roofType: 'gable', pitch: 25, wallType: 'log', species: 'pine', windows: 2, door: true, deck: true },
    icon: '<path d="M4 15 14 7l10 8M7 14v10h14V14" /><path d="M11 24v-5h6v5" /><path d="M24 3c-1.5 1.6 1.5 2.4 0 4M28 3c-1.5 1.6 1.5 2.4 0 4" />',
  },
  {
    id: 'cottage',
    label: 'Kesämökki',
    values: { length: 8, width: 6, wallHeight: 2.6, roofType: 'gable', pitch: 28, wallType: 'frame', species: 'red', windows: 4, door: true, deck: true },
    icon: '<path d="M3 15 14 5l11 10M6 13v11h16V13" /><path d="M19 8V4h3v6M11 24v-6h4v6M3 26h22" />',
  },
  {
    id: 'house',
    label: 'Omakotitalo',
    values: { length: 13, width: 9, wallHeight: 2.8, roofType: 'hip', pitch: 22, wallType: 'frame', species: 'white', windows: 9, door: true, deck: true },
    icon: '<path d="M2 15 7 7h14l5 8zM5 15v9h18v-9M10 24v-5h3v5M16 17h4v3h-4z" />',
  },
  {
    id: 'modern',
    label: 'Moderni',
    values: { length: 12, width: 6, wallHeight: 3, roofType: 'shed', pitch: 10, wallType: 'frame', species: 'tar', windows: 6, door: true, deck: false },
    icon: '<path d="M2 11 26 6v4M3 10v14h22V9" /><path d="M7 14h5v5H7zM15 14h6v5h-6z" />',
  },
];
