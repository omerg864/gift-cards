import { deviceName } from '@shared/utils/device';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { auth } from '../services/auth';

const DEVICES_QUERY_KEY = 'devices';

async function listSessions() {
	const { data, error } = await auth.listSessions();
	if (!data) throw new Error(error?.message || 'Could not load your devices');
	return data;
}

/** Where the user is logged in. Without the tokens, because what a query gives is saved in the browser. */
export const useDevices = () =>
	useQuery({
		queryKey: [DEVICES_QUERY_KEY],
		queryFn: async () => {
			const [sessions, { data: now, error }] = await Promise.all([
				listSessions(),
				auth.getSession(),
			]);
			// Otherwise the list would not say which device is this one.
			if (error) throw new Error(error.message || 'Could not load your devices');
			return sessions.map(({ id, userAgent, createdAt }) => ({
				id,
				name: deviceName(userAgent),
				createdAt,
				isCurrent: id === now?.session.id,
			}));
		},
		staleTime: 0,
	});

/** Logs out the device with this ID, or all the others without one. */
export const useDisconnect = () => {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: async (id?: string) => {
			if (id === undefined) return check(await auth.revokeOtherSessions());
			const session = (await listSessions()).find((each) => each.id === id);
			if (session) check(await auth.revokeSession({ token: session.token }));
		},
		onSettled: () =>
			queryClient.invalidateQueries({ queryKey: [DEVICES_QUERY_KEY] }),
	});
};

function check({ error }: { error: { message?: string } | null }): void {
	if (error) throw new Error(error.message || 'Could not log out the device');
}
