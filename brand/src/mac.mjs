// The name of the Mac in the pictures, so that they do not show whose machine it was.
export const named = (name) => ({ MAC_NAME: name, NODE_OPTIONS: `--import=${new URL('./name.mjs', import.meta.url).href}` });
