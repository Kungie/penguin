/**
 * For `todo` of a test that Windows does not pass yet. It still runs there and says what is missing, but does not fail the check.
 * Take it away from a test once it passes, and never put it on one that passes today.
 */
export const later = process.platform === 'win32' && 'not on Windows yet';
