import { useEffect, useState } from 'react';
import { auth, reach } from '../services/auth';
import { logOut } from '../services/client';
import { useAuthStore } from '../stores/useAuthStore';

/** Stays on top while someone is logged in as the user from Odin. */
export function OdinBar() {
	const { isAuthenticated, user } = useAuthStore();
	const shown = isAuthenticated && auth.isOdinLogin();
	const [endsAt, setEndsAt] = useState<number | null>(null);
	const [now, setNow] = useState(Date.now);

	useEffect(() => {
		if (!shown) return;
		void reach(auth.getSession()).then(({ data }) => {
			if (!data) return;
			setEndsAt(new Date(data.session.expiresAt).getTime());
			setNow(Date.now());
		});
		const timer = setInterval(() => setNow(Date.now()), 10_000);
		return () => clearInterval(timer);
	}, [shown]);

	const ended = shown && endsAt !== null && now >= endsAt;
	useEffect(() => {
		if (ended) void logOut();
	}, [ended]);

	if (!shown) return null;
	const minutes =
		endsAt === null ? null : Math.max(0, Math.ceil((endsAt - now) / 60_000));
	return (
		<div
			role="status"
			className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 bg-amber-400 px-4 py-2 text-sm text-black"
		>
			<span className="min-w-0 break-words">
				You are logged in as{' '}
				<bdi className="font-bold">{user?.name}</bdi>
				{minutes !== null &&
					`, for ${minutes} more ${minutes === 1 ? 'minute' : 'minutes'}`}
				. What you change is changed for them.
			</span>
			<button
				onClick={() => void logOut()}
				className="rounded-md bg-black px-3 py-1 font-medium text-white hover:bg-black/80"
			>
				Leave
			</button>
		</div>
	);
}
