import { create } from 'zustand';
import type { User } from '../../../shared/types/user.types';
import {
	EMAIL_STORAGE_KEY,
	USER_STORAGE_KEY,
} from '../constants/auth.constants';
import { goTo } from '../lib/goTo';
import { isOdinTab, readUser, savedUser, saveUser } from '../services/auth';

type AuthState = {
	isAuthenticated: boolean;
	user: User | null;
	email: string | null;
	setAuthenticated: (user: User) => void;
	updateUser: (user: Partial<User>) => void;
	removeAuthenticated: () => void;
	setEmail: (email: string | null) => void;
};

const user = savedUser();

/** Who is logged in. The login itself is in `services/auth`. */
export const useAuthStore = create<AuthState>((set, get) => ({
	isAuthenticated: user !== null,
	user,
	email: localStorage.getItem(EMAIL_STORAGE_KEY),
	setAuthenticated: (user) => {
		saveUser(user);
		set({ isAuthenticated: true, user });
	},
	removeAuthenticated: () => {
		saveUser(null);
		set({ isAuthenticated: false, user: null });
	},
	updateUser: (changes) => {
		const user = { ...get().user, ...changes } as User;
		saveUser(user);
		set({ user });
	},
	setEmail: (email) => {
		if (email) localStorage.setItem(EMAIL_STORAGE_KEY, email);
		else localStorage.removeItem(EMAIL_STORAGE_KEY);
		set({ email });
	},
}));

// All tabs share one login. If it becomes someone else's, this tab would encrypt their cards with the wrong key.
window.addEventListener('storage', ({ key, newValue }) => {
	const current = useAuthStore.getState().user;
	if (key !== USER_STORAGE_KEY || !current || isOdinTab()) return;
	if (readUser(newValue)?.id !== current.id) goTo('/');
});
