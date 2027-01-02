import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'react-toastify';
import { PASSWORD_RULE, password_regex } from '../lib/regex';
import { auth, reach } from '../services/auth';
import { useAuthStore } from '../stores/useAuthStore';
import Loading from './loading';
import { Button } from './ui/button';
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from './ui/card';
import { Input } from './ui/input';
import { Label } from './ui/label';

const EMPTY = { current: '', next: '', confirm: '' };
const FIELDS = [
	['current', 'Current Password', 'current-password'],
	['next', 'New Password', 'new-password'],
	['confirm', 'Confirm New Password', 'new-password'],
] as const;

const PasswordTab = () => {
	const { user } = useAuthStore();
	const [passwords, setPasswords] = useState(EMPTY);
	const [isLoading, setIsLoading] = useState(false);
	// Someone who signed up with Google has none until they choose one.
	const { data: hasPassword = true, isPending: isAsking } = useQuery({
		queryKey: ['has-password'],
		queryFn: async () => {
			const { data } = await reach(auth.listAccounts());
			return data?.some(({ providerId }) => providerId === 'credential') ?? true;
		},
		staleTime: 0,
	});

	const handlePasswordUpdate = async (e: React.FormEvent) => {
		e.preventDefault();
		if (!password_regex.test(passwords.next)) {
			toast.error(PASSWORD_RULE);
			return;
		}
		if (passwords.next !== passwords.confirm) {
			toast.error('New passwords do not match');
			return;
		}
		setIsLoading(true);
		const { error } = await reach(
			auth.changePassword({
				currentPassword: passwords.current,
				newPassword: passwords.next,
			})
		);
		setIsLoading(false);
		if (error) {
			toast.error(error.message || 'Could not change the password');
			return;
		}
		toast.success('Password updated successfully');
		setPasswords(EMPTY);
	};

	const sendLink = async () => {
		const { error } = await reach(
			auth.requestPasswordReset({ email: user!.email })
		);
		if (error) toast.error(error.message || 'Could not send the link');
		else toast.success(`We sent a link to ${user!.email}`);
	};

	if (isAsking || isLoading) return <Loading />;

	if (!hasPassword) {
		return (
			<Card>
				<CardHeader>
					<CardTitle>Choose a Password</CardTitle>
					<CardDescription>
						You log in with Google. To also log in with a password, choose
						one through a link that we send to your email.
					</CardDescription>
				</CardHeader>
				<CardContent>
					<Button onClick={() => void sendLink()}>Send me a link</Button>
				</CardContent>
			</Card>
		);
	}

	return (
		<Card>
			<CardHeader>
				<CardTitle>Change Password</CardTitle>
				<CardDescription>
					{PASSWORD_RULE}. This logs out your other devices.
				</CardDescription>
			</CardHeader>
			<CardContent>
				<form onSubmit={handlePasswordUpdate} className="space-y-4">
					{FIELDS.map(([name, label, autoComplete]) => (
						<div key={name} className="space-y-2">
							<Label htmlFor={name}>{label}</Label>
							<Input
								id={name}
								type="password"
								autoComplete={autoComplete}
								value={passwords[name]}
								onChange={(e) =>
									setPasswords({ ...passwords, [name]: e.target.value })
								}
								required
							/>
						</div>
					))}
					<Button type="submit">Update Password</Button>
				</form>
			</CardContent>
		</Card>
	);
};

export default PasswordTab;
