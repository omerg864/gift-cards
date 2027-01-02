/** The day of a saved date, whether it was saved as text or as a date. None when it is not one. */
export function dayOf(date: unknown): string | undefined {
  if (!date) return undefined;
  const time = new Date(date as string | Date);
  return Number.isNaN(time.getTime())
    ? undefined
    : time.toISOString().slice(0, 10);
}
