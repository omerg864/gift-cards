import { Navigate } from 'react-router-dom';
import { auth, ODIN_PAGE } from '../../services/auth';
import { useAuthStore } from '../../stores/useAuthStore';

interface ProtectedRouteProps {
	children: React.ReactNode;
}
const ProtectedRoute = ({ children }: ProtectedRouteProps) => {
    const { isAuthenticated } = useAuthStore();
	const path = window.location.pathname.slice(1);

	if (!isAuthenticated) {
		if (auth.isOdinLogin()) return <Navigate to={ODIN_PAGE} replace />;
		return (
			<Navigate
				to={path ? `/login?redirect=${path}` : '/login'}
				replace
			/>
		);
	}

	return children;
};

export default ProtectedRoute;
