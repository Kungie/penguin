// Penguin's agents. Each one is the arch from the logo, in one tone, with the marking its species is known by.
// Drawn on a 48-unit square: ink is currentColor, everything else is left open.
const body = 'M9 46V21a15 15 0 0 1 30 0v25Z';
const belly = 'M15.5 46V33.5a8.5 8.5 0 0 1 17 0V46Z';
const beak = 'M20.8 17.5h6.4L24 23Z';
const bird = (marks = '', { shape = body, front = belly, bill = beak, plus = '' } = {}) => `<path fill-rule="evenodd" d="${shape}${front}${bill}${marks}"/>${plus}`;
const dot = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0Z`;

export const SPECIES = {
  // Tall, with the patch behind the ear.
  emperor: { name: 'Emperor', does: 'Leads and splits the work', rights: 'editor', svg: bird('M12.2 17.6c2.6.4 4.2 2.4 4.2 5.4 0 1.5-.4 2.8-1.2 3.9l-3-2.8ZM35.8 17.6c-2.6.4-4.2 2.4-4.2 5.4 0 1.5.4 2.8 1.2 3.9l3-2.8Z', { shape: 'M10 46V17a14 14 0 0 1 28 0v29Z', bill: 'M21 13h6l-3 6Z' }) },
  // White rings around the eyes.
  adelie: { name: 'Adélie', does: 'Writes and changes code', rights: 'editor', svg: bird(`${dot(17, 17, 3.4)}${dot(31, 17, 3.4)}`, { plus: '<circle cx="17" cy="17" r="1.5"/><circle cx="31" cy="17" r="1.5"/>', bill: 'M21 20.5h6l-3 5Z' }) },
  // A band over the head, from eye to eye.
  gentoo: { name: 'Gentoo', does: 'Finds things fast', rights: 'viewer', svg: bird('M13.2 18.2a11 11 0 0 1 21.6 0l-3.6.8a7.4 7.4 0 0 0-14.4 0Z', { bill: 'M20.8 20h6.4L24 25.4Z' }) },
  // The line under the chin.
  chinstrap: { name: 'Chinstrap', does: 'Looks for leaks and weak spots', rights: 'viewer', svg: bird('M9 19.4c2.8 6.4 8.4 9.8 15 9.8s12.200-3.400 15-9.800v3.700c-3.300 5.300-8.700 8.200-15 8.200s-11.700-2.900-15-8.200Z', { front: 'M16 46v-7a8 8 0 0 1 16 0v7Z', bill: 'M20.8 15.500h6.400L24 21Z' }) },
  // Short spikes.
  rockhopper: { name: 'Rockhopper', does: 'Runs tests and hunts bugs', rights: 'editor', svg: bird('', { plus: '<path d="M13.500 12.500 6 4l3.200.6L8.600 0l4.700 3.700L14.500 0l4.200 7.300ZM34.500 12.500 42 4l-3.200.6.600-4.600-4.700 3.700L33.500 0l-4.200 7.300Z" transform="translate(0 1)"/>' }) },
  // Long plumes, swept back.
  macaroni: { name: 'Macaroni', does: 'Shapes screens and words', rights: 'editor', svg: bird('', { plus: '<path d="M22 6.200C15 3 7 5.200 1.500 13.500 7 9.700 12 9.400 16 11ZM26 6.200c7-3.200 15-1 20.500 7.300C41 9.700 36 9.400 32 11Z"/>' }) },
  // The teardrop.
  king: { name: 'King', does: 'Reviews before it lands', rights: 'viewer', svg: bird('M12.800 15.500c3.800 1.800 5 5 3.200 9.600-.9 2.300-2 3.700-3.600 4.700.9-4.700.9-9.500.4-14.300ZM35.200 15.500c-3.800 1.800-5 5-3.200 9.600.9 2.300 2 3.700 3.600 4.700-.9-4.700-.9-9.500-.4-14.300Z', { shape: 'M10 46V18a14 14 0 0 1 28 0v28Z', front: 'M16 46V37a8 8 0 0 1 16 0v9Z', bill: 'M21.500 12h5L24 21Z' }) },
  // The smallest.
  little: { name: 'Little', does: 'Small jobs on a small model', rights: 'viewer', svg: bird('', { shape: 'M14 46V32a10 10 0 0 1 20 0v14Z', front: 'M18.500 46v-6a5.500 5.500 0 0 1 11 0v6Z', bill: 'M21.700 29.500h4.600L24 33.600Z' }) },
};

export const icon = (id, size = 24) => `<svg class="bird" width="${size}" height="${size}" viewBox="0 0 48 48" fill="currentColor" aria-hidden="true">${SPECIES[id].svg}</svg>`;
