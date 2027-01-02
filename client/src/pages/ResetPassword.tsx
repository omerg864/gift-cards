'use client';

import type React from 'react';

import { useState } from 'react';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from '../components/ui/card';
import { CreditCard } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import { PASSWORD_RULE, password_regex } from '../lib/regex';
import Loading from '../components/loading';
import AuthMessage from '../components/AuthMessage';
import { auth, reach } from '../services/auth';

export default function ResetPasswordPage() {
	const token = useSearchParams()[0].get('token');
	const [isDone, setIsDone] = useState(false);

	const [password, setPassword] = useState('');
	const [confirmPassword, setConfirmPassword] = useState('');
	const [isLoading, setIsLoading] = useState(false);

	const handleSubmit = async (e: React.FormEvent) => {
		e.preventDefault();

		if (!password || !confirmPassword) {
			toast.error('Please fill in all fields');
			return;
		}

		if (password !== confirmPassword) {
			toast.error('Passwords do not match');
			return;
		}

		if (!password_regex.test(password)) {
			toast.error(PASSWORD_RULE);
			return;
		}

		setIsLoading(true);
		const { error } = await reach(
			auth.resetPassword({ token: token!, newPassword: password })
		);
		setIsLoading(false);
		if (error) toast.error(error.message || 'Could not save the password. Try again.');
		else setIsDone(true);
	};

	if (isDone) {
		return (
			<AuthMessage
				title="Password changed"
				text="Log in with your new password."
				link="/login"
				linkText="Log in"
			/>
		);
	}
	if (!token) {
		return (
			<AuthMessage
				title="This link does not work"
				text="It was already used, or it is too old."
				link="/forgot-password"
				linkText="Get a new link"
			/>
		);
	}

	if (isLoading) {
		return <Loading />;
	}

	return (
		<div className="container mx-auto flex items-center justify-center min-h-[calc(100vh-64px)] px-4 py-8">
			<Card className="w-full max-w-md">
				<CardHeader className="space-y-1">
					<div className="flex justify-center mb-4">
						<div className="rounded-full bg-primary/10 p-3">
							<CreditCard className="h-8 w-8 text-primary" />
						</div>
					</div>
					<CardTitle className="text-2xl text-center">
						Reset Password
					</CardTitle>
					<CardDescription className="text-center">
						Enter your new password below
					</CardDescription>
				</CardHeader>
				<CardContent>
					<form onSubmit={handleSubmit} className="space-y-4">
						<div className="space-y-2">
							<Label htmlFor="password">New Password</Label>
							<Input
								id="password"
								type="password"
								value={password}
								onChange={(e) => setPassword(e.target.value)}
								required
							/>
							<p className="text-xs text-muted-foreground">
								{PASSWORD_RULE}
							</p>
						</div>
						<div className="space-y-2">
							<Label htmlFor="confirmPassword">
								Confirm New Password
							</Label>
							<Input
								id="confirmPassword"
								type="password"
								value={confirmPassword}
								onChange={(e) =>
									setConfirmPassword(e.target.value)
								}
								required
							/>
						</div>
						<Button
							type="submit"
							className="w-full"
							disabled={isLoading}
						>
							{isLoading ? 'Resetting...' : 'Reset Password'}
						</Button>
					</form>
				</CardContent>
			</Card>
		</div>
	);
}
