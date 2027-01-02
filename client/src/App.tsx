import { ClientRoute } from '@omerg864/vidar';
import { GoogleOAuthProvider } from '@react-oauth/google';
import { useEffect } from 'react';
import { Route, Routes } from 'react-router-dom';
import { ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import { Header } from './components/Header';
import { OdinBar } from './components/OdinBar';
import ProtectedRoute from './components/routes/ProtectedRoute';
import UserRestrictedRoute from './components/routes/UserRestrictedRoute';
import './globals.css';
import CardDetails from './pages/CardDetails';
import ForgotPasswordPage from './pages/ForgotPassword';
import Home from './pages/Home';
import LoginPage from './pages/Login';
import OdinLoginPage from './pages/OdinLogin';
import ProfilePage from './pages/Profile';
import RegisterPage from './pages/Register';
import ResetPasswordPage from './pages/ResetPassword';
import SettingsPage from './pages/Settings';
import SupplierDetails from './pages/SupplierDetails';
import SuppliersList from './pages/SuppliersList';
import VerifiedPage from './pages/Verified';
import VerifyEmailPage from './pages/VerifyEmail';
import { auth } from './services/auth';
import { logOut } from './services/client';

function App() {
	// Also keeps the login going for whoever uses the app.
	useEffect(() => {
		if (!auth.getToken() || auth.isOdinLogin()) return;
		void auth.getSession().then(({ data, error }) => {
			if (!data && !error) void logOut({ expired: true });
		});
	}, []);

	return (
		<>
			<ToastContainer theme="dark" />
			<GoogleOAuthProvider
				clientId={import.meta.env.VITE_GOOGLE_CLIENT_ID}
			>
				<OdinBar />
				<Header />
							<Routes>
								<Route
									path="/"
									element={
										<ProtectedRoute>
											<Home />
										</ProtectedRoute>
									}
								/>
								<Route
									path="/card/:id"
									element={
										<ProtectedRoute>
											<CardDetails />
										</ProtectedRoute>
									}
								/>
								<Route
									path="/supplier/:id"
									element={
										<ProtectedRoute>
											<SupplierDetails />
										</ProtectedRoute>
									}
								/>
								<Route
									path="/supplier/list"
									element={
										<ProtectedRoute>
											<SuppliersList />
										</ProtectedRoute>
									}
								/>
								<Route
									path="/login"
									element={
										<UserRestrictedRoute>
											<LoginPage />
										</UserRestrictedRoute>
									}
								/>
								<Route
									path="/register"
									element={
										<UserRestrictedRoute>
											<RegisterPage />
										</UserRestrictedRoute>
									}
								/>
								<Route
									path="/profile"
									element={
										<ProtectedRoute>
											<ProfilePage />
										</ProtectedRoute>
									}
								/>
								<Route
									path="/settings"
									element={
										<ProtectedRoute>
											<SettingsPage />
										</ProtectedRoute>
									}
								/>
								<Route
									path="/forgot-password"
									element={
										<UserRestrictedRoute>
											<ForgotPasswordPage />
										</UserRestrictedRoute>
									}
								/>
								<Route
									path="/verify-email"
									element={
										<UserRestrictedRoute>
											<VerifyEmailPage />
										</UserRestrictedRoute>
									}
								/>
								{/* Links from emails, which also open in a browser that is logged in. */}
								<Route
									path={ClientRoute.ResetPassword}
									element={<ResetPasswordPage />}
								/>
								<Route path={ClientRoute.EmailVerified} element={<VerifiedPage />} />
								<Route path={ClientRoute.OdinLogin} element={<OdinLoginPage />} />
							</Routes>
			</GoogleOAuthProvider>
		</>
	);
}

export default App;
