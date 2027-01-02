import 'fake-indexeddb/auto';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { InternalAxiosRequestConfig } from 'axios';
import { del, get, set } from 'idb-keyval';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => vi.stubEnv('VITE_API_BASE_URL', 'https://api.test'));
const google = vi.hoisted(() => ({
	press: (() => {}) as (reply: { credential?: string }) => void,
}));
const goTo = vi.hoisted(() => vi.fn());
vi.mock('@react-oauth/google', () => ({
	GoogleOAuthProvider: ({ children }: { children: React.ReactNode }) => children,
	GoogleLogin: ({ onSuccess }: { onSuccess: typeof google.press }) => {
		google.press = onSuccess;
		return <span>Google</span>;
	},
}));
vi.mock('./lib/goTo', () => ({ goTo }));

const dana = {
	id: 'u1',
	name: 'Dana',
	email: 'dana@example.test',
	isVerified: true,
	admin: false,
	salt: 'salt',
	verifyToken: 'verify-token',
};
const yossi = { ...dana, id: 'u2', name: 'Yossi', email: 'yossi@example.test' };
const card = { id: 'c1', name: 'Birthday card', supplier: 's1', amount: 50, currency: 'ILS', isPhysical: false };
const CACHE = 'REACT_QUERY_OFFLINE_CACHE';
const password = 'Passw0rd!';

type Reply = { offline?: boolean; status?: number; body?: object | null; token?: string };
/** What Vidar and the API answer, by route. */
let replies: Record<string, Reply>;
let asked: { path: string; body: any; auth: string | null }[];
const askedFor = (path: string) => asked.filter((each) => each.path === path);
const answer = (path: string, body: unknown, auth: string | null) => {
	asked.push({ path, body, auth });
	return replies[path] ?? {};
};

beforeEach(() => {
	vi.stubGlobal('matchMedia', () => ({
		matches: false,
		addListener() {},
		removeListener() {},
		addEventListener() {},
		removeEventListener() {},
	}));
	vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
	localStorage.clear();
	sessionStorage.clear();
	goTo.mockClear();
	asked = [];
	replies = {
		'/api/user/profile': { body: dana },
		'/api/card': { body: [card] },
		'/api/supplier': { body: [] },
		'/get-session': { body: { user: { id: 'u1', name: 'Dana' }, session: { id: 'this', expiresAt: new Date(Date.now() + 1_800_000) } } },
	};
	vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
		const address = new URL(input instanceof Request ? input.url : String(input));
		const { offline, status = 200, body = { status: true }, token } = answer(
			address.pathname.replace('/api/auth', ''),
			init?.body ? JSON.parse(String(init.body)) : null,
			new Headers(init?.headers).get('authorization')
		);
		if (offline) throw new TypeError('Failed to fetch');
		return Response.json(body, { status, headers: token ? { 'set-auth-token': token } : {} });
	});
});
afterEach(async () => {
	cleanup();
	vi.unstubAllGlobals();
});

/** Opens a page as a browser does: everything starts again, and only what was saved is left. */
async function open(path: string) {
	cleanup();
	vi.resetModules();
	window.history.replaceState(null, '', path);
	const { Root } = await import('./Root');
	const { axiosClient } = await import('./services/client');
	axiosClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
		const { status = 200, body = {} } = answer(
			String(config.url),
			config.data,
			(config.headers.Authorization as string | undefined) ?? null
		);
		const response = { data: body, status, statusText: '', headers: {}, config };
		if (status === 200) return response;
		const { AxiosError } = await import('axios');
		throw new AxiosError('refused', undefined, config, null, response);
	};
	render(<Root />);
}
const saved = async () => get(CACHE, (await import('./services/api-cache')).idbStore);
const loggedIn = (user: object = dana) => {
	localStorage.setItem('vidar.token', 'token');
	localStorage.setItem('user', JSON.stringify(user));
};
const at = (path: string) => waitFor(() => expect(window.location.pathname).toBe(path));
const see = (text: string | RegExp) => screen.findByText(text);
const press = async (name: string | RegExp) => userEvent.click(await screen.findByRole('button', { name }));
const type = async (label: string, text: string) => userEvent.type(await screen.findByLabelText(label), text);

describe('logging in', () => {
	async function logIn() {
		await open('/login');
		await type('Email', dana.email);
		await type('Password', password);
		await press('Log in');
	}

	it('opens the cards with the new token, and keeps what the encryption key needs', async () => {
		replies['/sign-in/email'] = { body: { user: { id: 'u1' } }, token: 'new-token' };
		await logIn();
		await at('/');
		await see('BIRTHDAY CARD');
		expect(askedFor('/sign-in/email')[0].body).toMatchObject({ email: dana.email, password });
		expect(askedFor('/api/card')[0].auth).toBe('Bearer new-token');
		expect(JSON.parse(localStorage.getItem('user')!)).toMatchObject({ salt: 'salt', verifyToken: 'verify-token' });
	});

	it('does the same with Google', async () => {
		replies['/sign-in/social'] = { body: { user: { id: 'u1' } }, token: 'new-token' };
		await open('/login');
		await see('Google');
		google.press({ credential: 'id-token' });
		await see('BIRTHDAY CARD');
		expect(askedFor('/sign-in/social')[0].body).toMatchObject({ provider: 'google', idToken: { token: 'id-token' } });
	});

	it('shows why it was refused', async () => {
		replies['/sign-in/email'] = { status: 401, body: { message: 'Invalid email or password' } };
		await logIn();
		await see('Invalid email or password');
		expect(window.location.pathname).toBe('/login');
	});

	it('says so when the server cannot be reached', async () => {
		replies['/sign-in/email'] = { offline: true };
		await logIn();
		await see(/Could not reach the server/);
		expect(window.location.pathname).toBe('/login');
	});

	it('leads to the page for a new link when the email is not confirmed', async () => {
		replies['/sign-in/email'] = { status: 403, body: { code: 'EMAIL_NOT_VERIFIED', message: 'x' } };
		await logIn();
		await at('/verify-email');
		await press('Resend Verification Email');
		expect(askedFor('/send-verification-email')[0].body).toMatchObject({ email: dana.email });
	});

	it('does not stay half logged in when the user cannot be loaded', async () => {
		replies['/sign-in/email'] = { body: { user: { id: 'u1' } }, token: 'new-token' };
		replies['/api/user/profile'] = { status: 500 };
		await logIn();
		await see(/Could not load your account/);
		expect(localStorage.getItem('vidar.token')).toBeNull();
	});

	it('goes on to the page that was asked for', async () => {
		replies['/sign-in/email'] = { body: { user: { id: 'u1' } }, token: 'new-token' };
		await open('/settings');
		await at('/login');
		await type('Email', dana.email);
		await type('Password', password);
		await press('Log in');
		await at('/settings');
	});
});

describe('what stays in the browser', () => {
	const old = JSON.stringify({ timestamp: Date.now(), buster: '', clientState: { queries: [], mutations: [], of: 'someone' } });

	it('asks whoever had the old login to log in again, and forgets their cards', async () => {
		localStorage.setItem('isAuthenticated', 'true');
		localStorage.setItem('user', JSON.stringify(yossi));
		await open('/');
		await set(CACHE, old, (await import('./services/api-cache')).idbStore);
		await open('/');
		await at('/login');
		await waitFor(async () => expect(await saved()).toBeUndefined());
		expect(localStorage.getItem('isAuthenticated')).toBeNull();
	});

	it('forgets the cards when the login has ended', async () => {
		loggedIn();
		await open('/');
		await see('BIRTHDAY CARD');
		await waitFor(async () => expect(await saved()).toContain('Birthday card'), { timeout: 3_000 });
		replies['/api/card'] = { status: 401 };
		await open('/');
		await see('BIRTHDAY CARD');
		const { queryClient } = await import('./services/client');
		await queryClient.refetchQueries();
		await waitFor(() => expect(goTo).toHaveBeenCalledWith('/login?expired=true'));
		expect(localStorage.getItem('vidar.token')).toBeNull();
		expect(localStorage.getItem('user')).toBeNull();
		await new Promise((done) => setTimeout(done, 1_200));
		expect((await saved()) ?? '').not.toContain('Birthday card');
	});

	it('forgets them when the user logs out, also without a connection', async () => {
		loggedIn();
		await open('/');
		await waitFor(async () => expect(await saved()).toContain('Birthday card'), { timeout: 3_000 });
		replies['/sign-out'] = { offline: true };
		const { logOut } = await import('./services/client');
		await logOut();
		expect(goTo).toHaveBeenCalledWith('/login');
		expect(await saved()).toBeUndefined();
		expect(localStorage.getItem('vidar.token')).toBeNull();
	});

	it('starts again when another user logs in, in another tab', async () => {
		loggedIn();
		await open('/');
		await see('BIRTHDAY CARD');
		const tell = (user: object) =>
			window.dispatchEvent(new StorageEvent('storage', { key: 'user', newValue: JSON.stringify(user) }));
		tell({ ...dana, name: 'Dana K' });
		expect(goTo).not.toHaveBeenCalled();
		tell(yossi);
		expect(goTo).toHaveBeenCalledWith('/');
	});
});

describe('links in emails', () => {
	it('signs up and says to look in the inbox', async () => {
		await open('/register');
		await type('Name', 'Dana');
		await type('Email', dana.email);
		await type('Password', password);
		await type('Confirm Password', password);
		await press('Register');
		await at('/verify-email');
		expect(askedFor('/sign-up/email')[0].body).toMatchObject({ name: 'Dana', email: dana.email, password });
	});

	it('says that the email is confirmed, or that the link is too old', async () => {
		await open('/verified');
		await see('Email verified');
		await open('/verified?error=TOKEN_EXPIRED');
		await see('This link does not work');
	});

	it('sends a link for a new password', async () => {
		await open('/forgot-password');
		await type('Email', dana.email);
		await press('Send Reset Link');
		await see(/If an account exists/);
		expect(askedFor('/request-password-reset')[0].body).toMatchObject({ email: dana.email });
	});

	it('saves the new password, also in a browser that is logged in', async () => {
		loggedIn();
		await open('/reset-password?token=abc');
		await type('New Password', password);
		await type('Confirm New Password', password);
		await press('Reset Password');
		await see('Password changed');
		expect(askedFor('/reset-password')[0].body).toMatchObject({ token: 'abc', newPassword: password });
	});

	it('does not show the form without a token', async () => {
		await open('/reset-password?error=INVALID_TOKEN');
		await see('This link does not work');
	});
});

describe('the profile', () => {
	it('changes the password with the one from before', async () => {
		loggedIn();
		replies['/list-accounts'] = { body: [{ providerId: 'google' }, { providerId: 'credential' }] };
		await open('/profile?tab=password');
		await type('Current Password', 'old');
		await type('New Password', password);
		await type('Confirm New Password', password);
		await press('Update Password');
		await see('Password updated successfully');
		expect(askedFor('/change-password')[0].body).toMatchObject({ currentPassword: 'old', newPassword: password });
	});

	it('sends a link to someone who has only Google', async () => {
		loggedIn();
		replies['/list-accounts'] = { body: [{ providerId: 'google' }] };
		await open('/profile?tab=password');
		await press('Send me a link');
		await waitFor(() => expect(askedFor('/request-password-reset')[0].body).toMatchObject({ email: dana.email }));
	});

	it('lists the devices and logs one out', async () => {
		loggedIn();
		const session = (id: string, userAgent: string) => ({ id, token: `token-${id}`, userAgent, createdAt: new Date() });
		replies['/list-sessions'] = {
			body: [
				session('this', 'Mozilla/5.0 (Macintosh; Intel Mac OS X) Chrome/150.0 Safari/537.36'),
				session('phone', 'Mozilla/5.0 (iPhone; CPU iPhone OS 20_0) Version/20 Safari/604'),
			],
		};
		await open('/profile?tab=devices');
		await see('Chrome (macOS)');
		await see('Safari (iPhone)');
		expect(screen.getAllByText('Current Device')).toHaveLength(1);
		await press('Disconnect');
		await waitFor(() => expect(askedFor('/revoke-session')[0].body).toEqual({ token: 'token-phone' }));
		await press(/Disconnect All Other/);
		await waitFor(() => expect(askedFor('/revoke-other-sessions')).toHaveLength(1));
		// Tokens open the account, so they are never saved.
		await new Promise((done) => setTimeout(done, 1_200));
		expect((await saved()) ?? '').not.toContain('token-phone');
	});

	it('does not list devices without knowing which one is this', async () => {
		loggedIn();
		const session = { id: 'this', token: 't', userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X) Chrome/150.0 Safari/537.36', createdAt: new Date() };
		replies['/list-sessions'] = { body: [session] };
		const now = replies['/get-session'];
		replies['/get-session'] = { offline: true };
		// The list from an earlier visit would show at once.
		await del(CACHE, (await import('./services/api-cache')).idbStore);
		await open('/profile?tab=devices');
		await waitFor(() => expect(askedFor('/list-sessions').length).toBeGreaterThan(0));
		expect(screen.queryByText('Chrome (macOS)')).toBeNull();
		// It tries again by itself.
		replies['/get-session'] = now;
		await screen.findByText('Current Device', undefined, { timeout: 5_000 });
	});

	it('shows a new name at once', async () => {
		loggedIn();
		replies['/api/user/u1'] = { body: { ...dana, name: 'Dana K' } };
		await open('/profile');
		await press('Save Changes');
		await see('Profile updated successfully');
		expect(JSON.parse(localStorage.getItem('user')!).name).toBe('Dana K');
	});
});

describe('a login from Odin', () => {
	it('is only in its tab, and leaves everything of the browser’s own login as it was', async () => {
		loggedIn();
		await open('/');
		await waitFor(async () => expect(await saved()).toContain('Birthday card'), { timeout: 3_000 });
		const before = [JSON.stringify({ ...localStorage }), await saved()];

		replies['/odin-login'] = { body: {}, token: 'odin-token' };
		replies['/api/user/profile'] = { body: yossi };
		replies['/api/card'] = { body: [{ ...card, name: 'Of Yossi' }] };
		replies['/get-session'] = { body: { user: { id: 'u2', name: 'Yossi' }, session: { id: 'o', expiresAt: new Date(Date.now() + 1_790_000) } } };
		asked = [];
		await open('/odin-login#code=secret');
		await see('OF YOSSI');
		expect(screen.queryByText('BIRTHDAY CARD')).toBeNull();
		expect(window.location.hash).toBe('');
		expect(askedFor('/odin-login')[0].body).toEqual({ code: 'secret' });
		expect(askedFor('/api/card').every(({ auth }) => auth === 'Bearer odin-token')).toBe(true);
		expect((await screen.findByRole('status')).textContent).toMatch(/Yossi.*30 more minutes/);

		// The page is opened again in the same tab.
		await open('/');
		await see('OF YOSSI');
		await new Promise((done) => setTimeout(done, 1_200));
		expect([JSON.stringify({ ...localStorage }), await saved()]).toEqual(before);

		await press('Leave');
		await waitFor(() => expect(goTo).toHaveBeenCalledWith('/odin-login'));
		expect(askedFor('/sign-out')[0].auth).toBe('Bearer odin-token');
		expect([JSON.stringify({ ...localStorage }), await saved()]).toEqual(before);
		expect(JSON.stringify({ ...sessionStorage })).not.toMatch(/odin-token|Yossi/);
	});

	it('does not offer what only the user may do', async () => {
		sessionStorage.setItem('vidar.odin-token', 'odin-token');
		sessionStorage.setItem('user', JSON.stringify({ ...yossi, salt: undefined, verifyToken: undefined }));
		await open('/');
		await see(/has not chosen an encryption key yet/);
		await open('/profile');
		await screen.findAllByText('Profile Information');
		expect(screen.queryByText('Change Password')).toBeNull();
		expect(screen.queryByText('Encryption Key')).toBeNull();
		expect(screen.queryByText('Connected Devices')).toBeNull();
	});

	it('says so when the code is refused, and changes nothing', async () => {
		loggedIn();
		replies['/odin-login'] = { status: 401 };
		await open('/odin-login#code=old');
		await see(/does not work any more/);
		expect(localStorage.getItem('vidar.token')).toBe('token');
		await open('/odin-login');
		await see(/has ended/);
	});
});

it('shows the switch for new devices as it is saved', async () => {
	loggedIn();
	replies['/api/settings'] = { body: { email1MonthNotification: false, email2MonthNotification: false, emailOnNewDevice: true } };
	await open('/settings');
	await see('New Device Email Notification');
	await waitFor(() =>
		expect(screen.getAllByRole('switch').map((each) => each.getAttribute('aria-checked'))).toEqual(['false', 'false', 'true'])
	);
});
