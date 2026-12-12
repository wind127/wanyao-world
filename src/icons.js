// Compact line drawings for the map, traveller's satchel and reading desk.
const paths = {
  lab:'M3 3v17h18M7 16v-4m5 4V9m5 7V7M6 9l5-5 4 1 5-3',
  fate:'M5 3h13v17H5c-3 0-3-4 0-4h13M5 3v13m4-9h5m-5 4h4m5-6h3v16H6',
  fork:'M12 22v-6c0-6-8-5-8-11m0 0 3 2M4 5 2 8m10 8c0-6 8-5 8-11m0 0-3 2m3-2 2 3',
  map:'M3 18 9 7l4 7 3-4 6 9H2l1-1M7 11l2 2 1-2M16 3a2.5 2.5 0 1 0 .01 0',
  people:'M15 20v-2a6 6 0 0 0-12 0v2M9 4a3.5 3.5 0 1 0 .01 0M16 5a3.5 3.5 0 0 1 0 7M17 14c3 0 5 3 5 6',
  faction:'M5 22V3m0 2c6-6 10 5 16-1v11c-6 6-10-5-16 1M3 22h4',
  news:'M4 5h15v14c0 2 3 2 3 0V9h-3M4 5v14a2 2 0 0 0 2 2h15M7 9h9m-9 4h3m3 0h3M7 17h9',
  book:'M12 6C9 4 6 3 2 4v15c4-1 7 0 10 2 3-2 6-3 10-2V4c-4-1-7 0-10 2v15',
  save:'M4 8v12h16V8M3 4h18v4H3zM9 12h6',
  help:'M12 2a10 10 0 1 0 .01 0M9 9a3 3 0 1 1 5 2c-1 1-2 1-2 3m0 3h.1',
  plus:'M5 12h14M12 5v14',minus:'M5 12h14',
  compass:'M12 3a9 9 0 1 0 .01 0M16 8l-2 6-6 2 2-6zM12 1v2M12 21v2',
  back:'M14 5l-7 7 7 7',right:'M10 5l7 7-7 7',
  close:'M5 5l14 14M5 19 19 5',star:'M12 2l3 6.5 7 .9-5 5 1 7-6-3.2-6 3.2 1-7-5-5 7-.9z',
  bell:'M4 17c5-5-1-11 8-12 9 1 3 7 8 12q-8-2-16 0ZM10 19q2 4 4 0M12 5V2M7 12q5-1 10 0',
  wave:'M2 9q3 3 6 0t6 0 8 0M2 15q3 3 6 0t6 0 8 0',
  sun:'M12 7a5 5 0 1 0 .01 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5',
  cloud:'M6 16a5 5 0 0 1 0-10 7 7 0 0 1 13 3 4 4 0 0 1-1 8H6z',
  rain:'M5 14A4 4 0 1 1 6 6a6 6 0 0 1 12 1 4 4 0 1 1 1 7m-11 1-2 5m7-5-2 5m7-5-2 5',
  search:'M10 3a7 7 0 1 0 .01 0M15 15l6 6',
  pin:'M12 22S4 15 4 10a8 8 0 0 1 16 0c0 5-8 12-8 12M12 7a3 3 0 1 0 .01 0',
  download:'M12 3v12l5-5m-5 5-5-5M4 16v5h16v-5',
  play:'M7 4v16l13-8z',pause:'M7 5h3v14H7zM15 5h3v14h-3z',
  next:'M4 5v14l11-7zM18 5v14h1V5z',
  expand:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
  eye:'M2 12Q12-3 22 12 12 27 2 12M12 9a3 3 0 1 0 .01 0',
  quill:'M3 21 16 8M6 17C5 9 14 4 22 3l-3 8-4 1 1 2q-4 4-10 3Z'
}
export function icon(name) {
  return `<svg class="icon i-${name}" aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" fill="${['play','pause','next'].includes(name) ? 'currentColor' : 'none'}"><path d="${paths[name]}"/></svg>`
}
