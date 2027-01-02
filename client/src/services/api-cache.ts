import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import { createStore, del, get, set } from 'idb-keyval';
import { auth, isOdinTab } from './auth';

export const idbStore = createStore('my-db', 'my-store');

/** Keeps the cards for when there is no connection. Only for whoever is logged in to this browser. */
export const asyncStoragePersister = createAsyncStoragePersister({
	storage: {
		getItem: async (key) => {
			if (isOdinTab()) return null;
			if (auth.getToken()) return (await get<string>(key, idbStore)) ?? null;
			// What an earlier user left.
			await del(key, idbStore);
			return null;
		},
		setItem: async (key, value) => {
			if (!isOdinTab() && auth.getToken()) await set(key, value, idbStore);
		},
		removeItem: async (key) => {
			if (!isOdinTab()) await del(key, idbStore);
		},
	},
});
