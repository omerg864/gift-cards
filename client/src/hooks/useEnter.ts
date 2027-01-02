import { useCallback } from 'react';
import { toast } from 'react-toastify';
import { endLogin, queryClient } from '../services/client';
import { useAuthStore } from '../stores/useAuthStore';
import { fetchProfile } from './useUserQuery';

/** After Vidar let someone in: loads what the app knows about them. Says whether it worked. */
export function useEnter() {
	return useCallback(async (): Promise<boolean> => {
		try {
			queryClient.clear();
			useAuthStore.getState().setAuthenticated(await fetchProfile());
			return true;
		} catch {
			await endLogin();
			toast.error('Could not load your account. Try again.');
			return false;
		}
	}, []);
}
