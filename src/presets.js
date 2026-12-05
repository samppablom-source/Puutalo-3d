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
