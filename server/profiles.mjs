const defaults = {
  locale: 'en-PH',
  currency: 'PHP',
  timeZone: 'Asia/Manila',
};

export const profiles = {
  'bank-a': {
    ...defaults,
    id: 'fabric-demo-a',
    name: 'Fabric Demo Bank A',
    appearance: { primary: '#0D493B', interactive: '#18624C', canvas: '#F3F7F3' },
  },
  'bank-b': {
    ...defaults,
    id: 'fabric-demo-b',
    name: 'Fabric Demo Bank B',
    appearance: { primary: '#22599C', interactive: '#194B8C', canvas: '#F4F7FA' },
  },
};
