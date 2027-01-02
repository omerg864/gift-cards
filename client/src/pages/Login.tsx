'use client';

import type React from 'react';

import { ErrorCode } from '@omerg864/vidar';
import { CreditCard } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import GoogleLogin from '../components/GoogleLoginButton';
import Loading from '../components/loading';
import { Button } from '../components/ui/button';
import {
	Card,
	CardContent,
	CardDescription,
	CardFooter,
	CardHeader,
	CardTitle,
} from '../components/ui/card';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { useEnter } from '../hooks/useEnter';
import { email_regex } from '../lib/regex';
import { auth } from '../services/auth';
import { useAuthStore } from '../stores/useAuthStore';

export default function LoginPage() {
	const navigate = useNavigate();
	const expired = useSearchParams()[0].has('expired');
	const { setEmail: setAuthEmail } = useAuthStore();
	const enter = useEnter();
	const [email, setEmail] = useState('');
	const [password, setPassword] = useState('');
	const [isLoading, setIsLoading] = useState(false);

	const handleSubmit = async (e: React.FormEvent) => {
		e.preventDefault();

		if (!email || !password) {
			toast.error('Please enter your email and password');
			return;
		}

		if (!email_regex.test(email)) {
			toast.error('Please enter a valid email address');
			return;
		}

		setIsLoading(true);
		const { error } = await auth.signIn.email({ email, password });
		// The route then leads to the page that was asked for.
		if (!error) await enter();
		else if (error.code === ErrorCode.EmailNotVerified) {
			setAuthEmail(email);
			toast.error('Please verify your email');
			navigate('/verify-email');
		} else toast.error(error.message || 'Could not log in. Try again.');
		setIsLoading(false);
	};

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
						Welcome back
					</CardTitle>
					<CardDescription className="text-center">
						{expired
							? 'Your login has ended. Log in again to see your gift cards'
							: 'Enter your email and password to access your gift cards'}
					</CardDescription>
				</CardHeader>
				<CardContent>
					<form onSubmit={handleSubmit} className="space-y-4">
						<div className="space-y-2">
							<Label htmlFor="email">Email</Label>
							<Input
								id="email"
								type="email"
								value={email}
								onChange={(e) => setEmail(e.target.value)}
								required
							/>
						</div>
						<div className="space-y-2">
							<div className="flex items-center justify-between">
								<Label htmlFor="password">Password</Label>
								<Link
									to="/forgot-password"
									className="text-xs text-primary hover:underline"
								>
									Forgot password?
								</Link>
							</div>
							<Input
								id="password"
								type="password"
								value={password}
								onChange={(e) => setPassword(e.target.value)}
								required
							/>
						</div>
						<Button
							type="submit"
							className="w-full"
							disabled={isLoading}
						>
							{isLoading ? 'Logging in...' : 'Log in'}
						</Button>

						{/* Add Google sign-in button */}
						<div className="relative">
							<div className="absolute inset-0 flex items-center">
								<span className="w-full border-t" />
							</div>
							<div className="relative flex justify-center text-xs uppercase">
								<span className="bg-background px-2 text-muted-foreground">
									Or continue with
								</span>
							</div>
						</div>

						<GoogleLogin text="signin_with" />
					</form>
				</CardContent>
				<CardFooter className="flex flex-col">
					<div className="text-center text-sm text-muted-foreground mt-2">
						Don&apos;t have an account?{' '}
						<Link
							to="/register"
							className="text-primary hover:underline"
						>
							Register
						</Link>
					</div>
				</CardFooter>
			</Card>
		</div>
	);
}
