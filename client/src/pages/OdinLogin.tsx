import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import AuthMessage from '../components/AuthMessage';
import Loading from '../components/loading';
import { useEnter } from '../hooks/useEnter';
import { auth } from '../services/auth';

/** Where Odin sends whoever logs in as a user. Also where such a login ends. */
export default function OdinLoginPage() {
	const enter = useEnter();
	const navigate = useNavigate();
	const [text, setText] = useState('');

	useEffect(() => {
		void (async () => {
			// Null when the address has no code.
			const started = await auth.startOdinLogin();
			if (started === null) {
				setText('This login from Odin has ended. You can close this tab.');
			} else if (started && (await enter())) {
				navigate('/', { replace: true });
			} else {
				setText(
					'This login from Odin does not work any more. Start again in Odin.'
				);
			}
		})();
	}, [enter, navigate]);

	if (!text) return <Loading />;
	return (
		<AuthMessage
			title="Login from Odin"
			text={text}
			link="/"
			linkText="Go to my own account"
		/>
	);
}
