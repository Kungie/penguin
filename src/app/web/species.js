// Penguin's agents. Each one is the arch from the logo, with the marking its species is known by and one of the five signal tones.
// Drawn on a 48-unit square: ink is currentColor, everything else is left open.
const body = 'M9 46V21a15 15 0 0 1 30 0v25Z';
const belly = 'M15.5 46V33.5a8.5 8.5 0 0 1 17 0V46Z';
const beak = 'M20.8 17.5h6.4L24 23Z';
const bird = (marks = '', { shape = body, front = belly, bill = beak, plus = '' } = {}) => `<path fill-rule="evenodd" d="${shape}${front}${bill}${marks}"/>${plus}`;

export const SPECIES = {
  // Tall, with the patch behind the ear.
  emperor: { name: 'Emperor', does: 'Leads, splits the work, reviews it', tone: 'cloud', svg: bird('M12.2 17.6c2.6.4 4.2 2.4 4.2 5.4 0 1.5-.4 2.8-1.2 3.9l-3-2.8ZM35.8 17.6c-2.6.4-4.2 2.4-4.2 5.4 0 1.5.4 2.8 1.2 3.9l3-2.8Z', { shape: 'M10 46V17a14 14 0 0 1 28 0v29Z', bill: 'M21 13h6l-3 6Z' }) },
  // Long plumes, swept back.
  macaroni: { name: 'Macaroni', does: 'Builds code, screens and words', tone: 'violet', svg: bird('', { plus: '<path d="M22 6.200C15 3 7 5.200 1.500 13.500 7 9.700 12 9.400 16 11ZM26 6.200c7-3.200 15-1 20.500 7.300C41 9.700 36 9.400 32 11Z"/>' }) },
  // Short spikes.
  rockhopper: { name: 'Rockhopper', does: 'Tests, hunts bugs and leaks', tone: 'rose', svg: bird('', { plus: '<path d="M13.500 12.500 6 4l3.200.6L8.600 0l4.700 3.700L14.500 0l4.200 7.300ZM34.500 12.500 42 4l-3.200.6.600-4.600-4.700 3.700L33.500 0l-4.200 7.300Z" transform="translate(0 1)"/>' }) },
  // A band over the head, from eye to eye.
  gentoo: { name: 'Gentoo', does: 'Finds things fast', tone: 'local', svg: bird('M13.2 18.2a11 11 0 0 1 21.6 0l-3.6.8a7.4 7.4 0 0 0-14.4 0Z', { bill: 'M20.8 20h6.4L24 25.4Z' }) },
  // The smallest, and blue in the wild too.
  little: { name: 'Little', does: 'Small jobs, a few lines back', tone: 'mask', svg: bird('', { shape: 'M14 46V32a10 10 0 0 1 20 0v14Z', front: 'M18.500 46v-6a5.500 5.500 0 0 1 11 0v6Z', bill: 'M21.700 29.500h4.600L24 33.600Z' }) },
};
/** Old sessions and older friends know species that are gone. They get the plain arch. */
export const speciesOf = (id) => (Object.hasOwn(SPECIES, id) ? SPECIES[id] : { name: id ? id[0].toUpperCase() + id.slice(1) : 'Agent', does: '', tone: 'dim', svg: bird() });

/** The arch as a line drawing, for the empty session. */
export const outline = () => `<svg class="outline" viewBox="0 0 48 48" fill="none" stroke="currentColor" aria-hidden="true">${[body, belly, beak].map((d) => `<path vector-effect="non-scaling-stroke" d="${d}"/>`).join('')}</svg>`;

/** An agent has the tone of its species. A person chose one. */
export const icon = (id, size = 24, tone) => { const s = speciesOf(id); return `<svg class="bird" width="${size}" height="${size}" viewBox="0 0 48 48" fill="currentColor" style="color:var(--${/^[a-z]+$/.test(tone ?? '') ? tone : s.tone})" aria-hidden="true">${s.svg}</svg>`; };
