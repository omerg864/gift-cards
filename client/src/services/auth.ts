import { createVidarClient } from '@omerg864/vidar';
import type { User } from '@shared/types/user.types';
import { USER_STORAGE_KEY } from '../constants/auth.constants';

/** Logging in and out, passwords, emails and devices. */
export const auth = createVidarClient({
	url: import.meta.env.VITE_API_BASE_URL || window.location.origin,
	tokens: 'header',
});

/** Where a login from Odin starts, and where it ends. */
export const ODIN_PAGE = '/odin-login';

/** Whether this tab is for a login from Odin, which must leave the browser's own login and cards alone. */
export const isOdinTab = (): boolean =>
	auth.isOdinLogin() || window.location.pathname === ODIN_PAGE;

// What the login from before Vidar left behind.
for (const key of ['isAuthenticated', 'device_id']) {
	localStorage.removeItem(key);
}

/** A login from Odin is only in this tab. The other tabs keep their own user. */
const storage = () => (auth.isOdinLogin() ? sessionStorage : localStorage);

/** The user from the last visit, so that the page does not wait for the server. */
export function savedUser(): User | null {
	if (!auth.getToken()) return null;
	return readUser(storage().getItem(USER_STORAGE_KEY));
}

export function readUser(text: string | null): User | null {
	try {
		const user = JSON.parse(text ?? 'null');
		return user?.id ? user : null;
	} catch {
		return null;
	}
}

export function saveUser(user: User | null): void {
	if (user) storage().setItem(USER_STORAGE_KEY, JSON.stringify(user));
	else storage().removeItem(USER_STORAGE_KEY);
}

type Problem = { status: number; message?: string; code?: string };

/** Vidar's calls fail outright when the server cannot be reached. This makes that an ordinary `error`. */
export async function reach<T extends { data: unknown; error: unknown }>(
	call: Promise<T>
): Promise<T | { data: null; error: Problem }> {
	try {
		return await call;
	} catch {
		return {
			data: null,
			error: {
				status: 0,
				message: 'Could not reach the server. Try again.',
			},
		};
	}
}
