import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import AuthMessage from '../components/AuthMessage';
import Loading from '../components/loading';
import { useEnter } from '../hooks/useEnter';
import { auth } from '../services/auth';

/** Takes the code out of the address at once, so that it does not stay in the history. */
function takeCode(): string | null {
	const code = new URLSearchParams(window.location.hash.slice(1)).get('code');
	if (code) {
		window.history.replaceState(
			window.history.state,
			'',
			window.location.pathname
		);
	}
	return code;
}

// A code works once, and React may start a page twice.
let entering: Promise<boolean> | undefined;
function start(): Promise<boolean> | undefined {
	const code = takeCode();
	if (code) entering = auth.startOdinLogin(code);
	return entering;
}

/** Where Odin sends whoever logs in as a user. Also where such a login ends. */
export default function OdinLoginPage() {
	const enter = useEnter();
	const navigate = useNavigate();
	const [text, setText] = useState('');

	useEffect(() => {
		const started = start();
		if (!started) {
			setText('This login from Odin has ended. You can close this tab.');
			return;
		}
		void started
			.then((ok) => ok && enter())
			.then((ok) => {
				entering = undefined;
				if (ok) navigate('/', { replace: true });
				else {
					setText(
						'This login from Odin does not work any more. Start again in Odin.'
					);
				}
			});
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
