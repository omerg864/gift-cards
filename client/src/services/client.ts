import { ClientRoute } from '@omerg864/vidar';
import { QueryClient } from '@tanstack/react-query';
import axios from 'axios';
import { goTo } from '../lib/goTo';
import { useAuthStore } from '../stores/useAuthStore';
import { asyncStoragePersister } from './api-cache';
import { auth } from './auth';

const NO_RETRY_STATUS_CODES = [409, 422, 429, 401];

interface GenerateLinkParams {
	baseUrl?: string;
	route: string[];
	params?: Record<string, string>;
}

export function generateLink({
	baseUrl = '',
	route,
	params,
}: GenerateLinkParams): string {
	let path = route.join('');

	if (params) {
		Object.entries(params).forEach(([key, value]) => {
			path = path.replace(`:${key}`, value);
		});
	}

	// remove double slashes
	path = path.replace(/([^:]\/)\/+/g, '$1');

	const fullUrl = `${baseUrl}${path}`;
	return fullUrl.endsWith('/') ? fullUrl.slice(0, -1) : fullUrl;
}

function retryFunction(failureCount: number, error: unknown): boolean {
	if (!navigator.onLine) {
		return false;
	}
	if (axios.isAxiosError(error)) {
		const status = error.response?.status;
		// Don't retry if 409, 422, 429, or 401
		if (NO_RETRY_STATUS_CODES.includes(status ?? 0)) return false;
	}
	// Retry up to 2 times for other errors
	return failureCount < 2;
}

export const queryClient = new QueryClient({
	defaultOptions: {
		queries: {
			retry: retryFunction,
			retryDelay: 1000,
			staleTime: 5 * 60 * 1000, // data fresh for 5 minutes
		},
		mutations: {
			retry: retryFunction,
			retryDelay: 1000,
		},
	},
});

export const axiosClient = axios.create({
	baseURL: import.meta.env.VITE_API_BASE_URL || '',
	timeout: 10_000,
	headers: {
		Accept: 'application/json',
		'Content-Type': 'application/json',
	},
});

axiosClient.interceptors.request.use((config) => {
	const token = auth.getToken();
	if (token) config.headers.Authorization = `Bearer ${token}`;
	return config;
});

axiosClient.interceptors.response.use(undefined, (error) => {
	const sent = error.config?.headers?.Authorization;
	// A slow reply to an earlier login says nothing about the one of now.
	if (error.response?.status === 401 && sent === `Bearer ${auth.getToken()}`) {
		void logOut({ expired: true });
	}
	return Promise.reject(error);
});

let leaving: Promise<void> | undefined;

/**
 * Ends the login here and on the server, forgets the cards, and leaves the page. Many requests can be refused
 * together, and then it happens once.
 */
export function logOut({ expired = false } = {}): Promise<void> {
	leaving ??= (async () => {
		const fromOdin = auth.isOdinLogin();
		await endLogin();
		if (fromOdin) goTo(ClientRoute.OdinLogin);
		else goTo(expired ? '/login?expired=true' : '/login');
	})().finally(() => {
		leaving = undefined;
	});
	return leaving;
}

/** Like `logOut`, but stays on the page. */
export async function endLogin(): Promise<void> {
	const fromOdin = auth.isOdinLogin();
	useAuthStore.getState().removeAuthenticated();
	queryClient.clear();
	// Removes the token also when the server cannot be reached.
	await auth.signOut();
	// The browser's own login keeps its cards when one from Odin ends.
	if (!fromOdin) await asyncStoragePersister.removeClient();
}
