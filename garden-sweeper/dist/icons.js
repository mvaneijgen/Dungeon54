// Shared petal shape keeps the flowers on the board and in the planter related.
function bloom(x, y, scale, color) {
  return `<g transform="translate(${x} ${y}) scale(${scale})">
    <path fill="${color}" d="M0-3C-5-9-7-3-4-1c-7-1-6 5-1 5-3 5 3 7 5 2 2 5 7 3 5-2 6 1 7-5 1-6 3-5-3-8-6-1Z"/>
    <circle cy="1" r="2.25" fill="#efc261"/>
  </g>`;
}

const pieces = {
  flower: `<path d="M20 35c1-5 1-14 0-20" fill="none" stroke="#486747" stroke-width="2.3"/>
    <path d="M20 30C13 30 9 26 9 21c6 0 11 3 11 9Zm2-5c0-6 5-10 11-10-1 6-5 11-11 10Z" fill="#638057"/>
    ${bloom(20, 11, 1.42, '#c9694c')}`,
  bed: `<g stroke="#486747" stroke-width="1.8" fill="none"><path d="M11 26 9 15m11 11 1-16m7 16 3-10"/></g>
    <path fill="#638057" d="M13 24c-5 0-8-3-8-6 5 0 7 2 8 6Zm6-3c-5-1-7-4-7-7 5 1 7 3 7 7Zm4 0c0-5 3-8 7-8-1 4-3 7-7 8Zm7 2c1-4 4-5 7-5-1 4-3 6-7 5Z"/>
    ${bloom(8, 13, .78, '#cc7152')}${bloom(21, 8, .93, '#d59b35')}${bloom(32, 14, .7, '#c3634a')}
    <path d="m5 25 31-1-3 11-24 1Z" fill="#b86d4d"/><path d="m4 23 33-1 .5 4-33 1Z" fill="#d78e68"/>
    <path d="m10 29 21-.8" stroke="#975439" stroke-width="1.1"/>`,
  can: `<path d="M22 18c0-14 13-14 12-2" fill="none" stroke="#45666a" stroke-width="3.1"/>
    <path d="m20 26-8-4-6-9 2-2 8 7 5 1Z" fill="#6e999c"/>
    <path d="m3 14 6-5 2 2-6 5Z" fill="#466a70"/>
    <path d="m16 15 17-1 3 16c-3 5-17 6-21 2Z" fill="#74a2a6"/>
    <path d="m17 15 16-1 .5 2.5-17.4 1.1Z" fill="#9bbdbb"/>
    <path d="M17 31c5 1 13 0 18-2" fill="none" stroke="#527b80" stroke-width="1.6"/>
    <path d="m23 19-.5 8" fill="none" stroke="#afcbca" stroke-width="1.6"/>`,
  weed: `<path d="M20 35c2-10 1-19-2-27m2 23c-3-7-7-11-12-13m12 10c4-6 8-11 12-12" fill="none" stroke="#3f5941" stroke-width="2" stroke-linecap="round"/>
    <path d="M18 14c-5-3-6-8-4-12 5 3 6 7 4 12Zm3 7c-1-6 2-11 6-13 1 6-1 10-6 13Zm-6 5c-6 0-9-4-11-9 6 1 10 4 11 9Zm11-3c0-5 4-8 10-9-2 5-5 8-10 9Z" fill="#54704b"/>`,
  flag: `<path d="m13 35 1-30" fill="none" stroke="#785e43" stroke-width="2.6" stroke-linecap="round"/>
    <path d="M15 5c5-3 10 4 17 3l-5 5 3 3c-7 2-10-4-16-2Z" fill="#c86b50"/>
    <path d="M16 6c4-1 7 2 11 3" fill="none" stroke="#df9372" stroke-width="1.2"/>`,
  soil: `<g fill="#5f6843" opacity=".46"><ellipse cx="13" cy="24" rx="1.7" ry="1.1" transform="rotate(-19 13 24)"/>
    <ellipse cx="23" cy="19" rx="1.4" ry=".95"/><path d="M20 27c1.1-2 2.7-2.5 4-2.3-.7 1.8-1.9 2.7-4 2.3Z"/></g>`,
};

const controls = {
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M19 5l-1.5 1.5m-11 11L5 19"/>',
  moon: '<path d="M20.6 14.2A8.9 8.9 0 0 1 9.8 3.4a9 9 0 1 0 10.8 10.8Z"/>',
  trowel: '<path d="m7 15 7-7m-3 1 4 4-5 5c-2 2-5 2-7 3 1-3 1-6 3-8l2-2m6-3 4-5c1-1 3-1 4 0s1 2 0 3l-5 4"/>',
  sprout: '<path d="M12 21v-6m0 1c-6 1-9-3-9-8 5 0 9 2 9 8Zm.2-3C12 6 16 3 22 3c0 6-4 10-9.8 10Z"/>',
  reset: '<path d="M3.5 10a8.5 8.5 0 1 1 1.8 7.5M3.5 4.5V10H9"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.4 9.3a2.7 2.7 0 0 1 5.4.1c0 2.2-2.8 2.5-2.8 4.7m0 2.4v.1"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  water: '<path d="M12 2c-2 4-7 9-7 13a7 7 0 0 0 14 0c0-4-5-9-7-13Z"/><path d="M8.5 15a3.6 3.6 0 0 0 3.5 3.5"/>',
  book: '<path d="M12 6C9 4 5 4 2.5 4.5v14C6 18 9 18 12 20c3-2 6-2 9.5-1.5v-14C18 4 15 4 12 6Zm0 0v14"/>',
  chevron: '<path d="m6 9 6 6 6-6"/>',
  check: '<path d="m4 12 5 5L20 6"/>',
};

export function icon(name, className = '') {
  const isPiece = Object.hasOwn(pieces, name);
  if (!isPiece && !Object.hasOwn(controls, name)) return '';
  const cssClass = className.replace(/[^\w -]/g, '');
  const attributes = isPiece
    ? 'viewBox="0 0 40 40"'
    : 'viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"';
  return `<svg xmlns="http://www.w3.org/2000/svg" class="${cssClass}" ${attributes} aria-hidden="true" focusable="false">${isPiece ? pieces[name] : controls[name]}</svg>`;
}
