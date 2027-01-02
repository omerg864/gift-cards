import { useSearchParams } from 'react-router-dom';
import AuthMessage from '../components/AuthMessage';

/** Where the link that confirms an email leads, with `?error=` when it was refused. */
export default function VerifiedPage() {
	if (useSearchParams()[0].has('error')) {
		return (
			<AuthMessage
				title="This link does not work"
				text="It was already used, or it is too old."
				link="/verify-email"
				linkText="Get a new link"
			/>
		);
	}
	return (
		<AuthMessage
			title="Email verified"
			text="You can now log in to your account."
			link="/login"
			linkText="Log in"
		/>
	);
}
