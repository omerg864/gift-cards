/** Loads a page anew, so that nothing of the last user stays in memory, such as the encryption key. */
export const goTo = (page: string): void => window.location.replace(page);
