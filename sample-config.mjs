// Made-up settings the tests load, since the extension itself starts with none. Not loaded by Chrome.
export const SAMPLE = {
  accounts: [
    'me@personal.example',
    'me@gmail.example',
    'me@northwind.example',
    'analytics@northwind.example',
    'me@acme.example',
    'data@acme.example',
    'me@globex.example',
    'reports@globex.example',
  ],
  agencies: [
    { name: 'Northwind', aliases: ['Northwind', 'NW'], sites: ['northwind.example', 'app.asana.com'],
      data: 'analytics@northwind.example', work: 'me@northwind.example' },
    { name: 'Acme', aliases: ['Acme'], sites: ['acme.example'],
      data: 'data@acme.example', work: 'me@acme.example' },
    { name: 'Globex', aliases: ['Globex', 'Globex Corp'], sites: ['globex.example', 'wrike.com'],
      data: 'reports@globex.example', work: 'me@globex.example' },
    { name: 'Personal', aliases: ['Personal', 'ME', 'Side Project'], sites: ['personal.example'],
      data: 'me@personal.example', work: 'me@personal.example' },
  ],
  rules: '',
};
