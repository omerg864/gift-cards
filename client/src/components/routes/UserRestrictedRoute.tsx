import { Navigate, useSearchParams } from 'react-router-dom';
import { useAuthStore } from '../../stores/useAuthStore';

interface UserRestrictedRouteProps {
	children: React.ReactNode;
}

const UserRestrictedRoute = ({
	children,
}: UserRestrictedRouteProps) => {
    const { isAuthenticated } = useAuthStore();
	const [searchParams] = useSearchParams();

	if (isAuthenticated) {
		return (
			<Navigate
				// Always a page of this site, also for an address such as `//evil.com`.
				to={`/${(searchParams.get('redirect') ?? '').replace(/^[/\\]+/, '')}`}
				replace
			/>
		);
	}

	return children;
};

export default UserRestrictedRoute;
