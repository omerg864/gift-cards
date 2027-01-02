const unfinished = new Set<Promise<unknown>>();

/** Lets `work` go on next to the request. The reply must then wait for `allFinished`. `work` must not fail. */
export function goOn(work: Promise<unknown>): void {
  unfinished.add(work);
  void work.finally(() => unfinished.delete(work));
}

export async function allFinished(): Promise<void> {
  await Promise.all(unfinished);
}
