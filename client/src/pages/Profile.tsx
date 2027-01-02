import { getCloudinaryUrl } from '@/lib/utils';
import { GlobeLock, Laptop, Lock, User } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ConnectedDevicesTab } from '../components/ConnectedDevicesTab';
import EncryptionTab from '../components/EncryptionTab';
import PasswordTab from '../components/PasswordTab';
import ProfileTab from '../components/ProfileTab';
import { Avatar, AvatarFallback, AvatarImage } from '../components/ui/avatar';
import { Button } from '../components/ui/button';
import { Card, CardContent } from '../components/ui/card';
import {
    Tabs,
    TabsContent,
    TabsList,
    TabsTrigger,
} from '../components/ui/tabs';
import { auth } from '../services/auth';
import { useAuthStore } from '../stores/useAuthStore';

export default function ProfilePage() {
	const { user } = useAuthStore();
	const [searchParams, setSearchParams] = useSearchParams();
	// The others would last longer than a login from Odin, or lock the user out.
	const isOdinLogin = auth.isOdinLogin();
	const tab = (!isOdinLogin && searchParams.get('tab')) || 'profile';
	const [activeTab, setActiveTab] = useState(tab);

	return (
		<div className="container mx-auto px-4 py-8">
			<h1 className="text-3xl font-bold mb-8">Your Profile</h1>

			<div className="grid md:grid-cols-[250px_1fr] gap-8">
				<div className="space-y-6">
					<Card>
						<CardContent className="p-6">
							<div className="flex flex-col items-center space-y-4">
								<Avatar className="h-24 w-24">
									<AvatarImage
										src={getCloudinaryUrl(user?.image)}
										alt={user?.name || ''}
									/>
									<AvatarFallback className="text-2xl">
										{user?.name.charAt(0).toUpperCase() ||
											'U'}
									</AvatarFallback>
								</Avatar>
								<div className="text-center">
									<h2 className="text-xl font-bold">
										{user?.name}
									</h2>
									<p className="text-sm text-muted-foreground">
										{user?.email}
									</p>
								</div>
							</div>
						</CardContent>
					</Card>

					<div className="hidden md:block">
						<div className="space-y-2">
							<Button
								variant={
									activeTab === 'profile'
										? 'default'
										: 'ghost'
								}
								className="w-full justify-start"
								onClick={() => {
									setActiveTab('profile');
									setSearchParams({ tab: 'profile' });
								}}
							>
								<User className="mr-2 h-4 w-4" />
								Profile Information
							</Button>
							{!isOdinLogin && (<>
							<Button
								variant={
									activeTab === 'password'
										? 'default'
										: 'ghost'
								}
								className="w-full justify-start"
								onClick={() => {
									setActiveTab('password');
									setSearchParams({ tab: 'password' });
								}}
							>
								<Lock className="mr-2 h-4 w-4" />
								Change Password
							</Button>
							<Button
								variant={
									activeTab === 'encryption'
										? 'default'
										: 'ghost'
								}
								className="w-full justify-start"
								onClick={() => {
									setActiveTab('encryption');
									setSearchParams({ tab: 'encryption' });
								}}
							>
								<GlobeLock className="mr-2 h-4 w-4" />
								Encryption Key
							</Button>
							<Button
								variant={
									activeTab === 'devices'
										? 'default'
										: 'ghost'
								}
								className="w-full justify-start"
								onClick={() => {
									setActiveTab('devices');
									setSearchParams({ tab: 'devices' });
								}}
							>
								<Laptop className="mr-2 h-4 w-4" />
								Connected Devices
							</Button>
							</>)}
						</div>
					</div>
				</div>

				<div>
					<Tabs
						value={activeTab}
						onValueChange={setActiveTab}
						className="w-full"
					>
						<TabsList className="md:hidden grid w-full grid-cols-4">
							<TabsTrigger value="profile">Profile</TabsTrigger>
							{!isOdinLogin && (<>
							<TabsTrigger value="password">Password</TabsTrigger>
							<TabsTrigger value="encryption">
								Encryption
							</TabsTrigger>
							<TabsTrigger value="devices">
								Devices
							</TabsTrigger>
							</>)}
						</TabsList>

						<TabsContent value="profile">
							<ProfileTab />
						</TabsContent>

						<TabsContent value="password">
							<PasswordTab />
						</TabsContent>

						<TabsContent value="encryption">
							<EncryptionTab />
						</TabsContent>

						<TabsContent value="devices">
							<ConnectedDevicesTab />
						</TabsContent>
					</Tabs>
				</div>
			</div>
		</div>
	);
}
