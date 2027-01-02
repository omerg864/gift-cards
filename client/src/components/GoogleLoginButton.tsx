import { GoogleLogin } from '@react-oauth/google';
import { toast } from 'react-toastify';
import { useEnter } from '../hooks/useEnter';
import { auth, reach } from '../services/auth';

/** Google's own button, for signing up and logging in. Gives the ID token that Vidar checks. */
const GoogleLoginButton = ({ text }: { text: 'signin_with' | 'signup_with' }) => {
	const enter = useEnter();
	const failed = (message = 'Google login failed') => void toast.error(message);

	const logIn = async (token: string | undefined) => {
		if (!token) return failed();
		const { error } = await reach(
			auth.signIn.social({ provider: 'google', idToken: { token } })
		);
		if (error) return failed(error.message);
		await enter();
	};

	return (
		<div className="flex justify-center">
			<GoogleLogin
				text={text}
				theme="filled_black"
				width={300}
				onSuccess={({ credential }) => void logIn(credential)}
				onError={() => failed()}
			/>
		</div>
	);
};

export default GoogleLoginButton;
