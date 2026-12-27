import { useState } from 'react';
import { toast } from 'react-toastify';
import { useEncryption } from '../context/EncryptionContext';
import { useGetCards } from '../hooks/useCardQuery';
import {
    fetchProfile,
    useResetEncryptionKey,
    useUpdateEncryptionKey,
} from '../hooks/useUserQuery';
import {
    decryptCardFields,
    encryptCard,
    generateSaltAndVerifyToken,
    validateGlobalKey,
} from '../lib/cryptoHelpers';
import { toastError } from '../lib/utils';
import { useAuthStore } from '../stores/useAuthStore';
import EncryptionForm from './EncryptionForm';
import Loading from './loading';
import { Button } from './ui/button';

const EncryptionTab = () => {
	const [isLoading, setIsLoading] = useState(false);
	const { user, updateUser } = useAuthStore();
	const { setGlobalKey, clearGlobalKey } = useEncryption();
	const { refetch: refetchCards } = useGetCards();
	const [resetKeyForm, setResetKeyForm] = useState(false);

	const updateEncryptionKeyMutation = useUpdateEncryptionKey();
	const resetEncryptionKeyMutation = useResetEncryptionKey();

	const handleEncryptionUpdate = async (
		newKey: string,
		confirmKey: string,
		currentKey: string
	) => {
		if (!user) {
			toast.error('User not found');
			return false;
		}
		if (!user.salt || !user.verifyToken) {
			toast.error('User encryption data not found');
			return false;
		}

		if (!currentKey || !newKey || !confirmKey) {
			toast.error('All Encryption fields are required');
			return false;
		}
		if (!validateGlobalKey(user.verifyToken, currentKey, user.salt)) {
			toast.error('Current Encryption Key is incorrect');
			return false;
		}

		if (newKey !== confirmKey) {
			toast.error('New encryption keys do not match');
			return false;
		}

		setIsLoading(true);
		try {
			// The key and the cards may have changed on another device.
			const profile = await fetchProfile();
			if (profile.salt !== user.salt) {
				clearGlobalKey();
				updateUser({
					salt: profile.salt,
					verifyToken: profile.verifyToken,
				});
				toast.error(
					'Your Encryption Key was changed on another device. Try again with that key.'
				);
				return false;
			}
			const { data: giftCards } = await refetchCards({
				throwOnError: true,
			});

			const { salt, verifyToken } = generateSaltAndVerifyToken(newKey);
			const cards = (giftCards ?? [])
				.filter((card) => card.cardNumber || card.cvv)
				.map((card) => ({
					id: card.id,
					...encryptCard(
						decryptCardFields(card, currentKey, user.salt!),
						newKey,
						salt
					),
				}));

			await updateEncryptionKeyMutation.mutateAsync({
				salt,
				verifyToken,
				cards,
			});
			setGlobalKey(newKey);
			updateUser({
				salt,
				verifyToken,
			});
			toast.success('Encryption Key updated successfully');
			return true;
		} catch (error) {
			toastError(error);
			return false;
		} finally {
			setIsLoading(false);
		}
	};

	const handleEncryptionReset = async (
		newKey: string,
		confirmKey: string
	) => {
		if (!user) {
			toast.error('User not found');
			return false;
		}
		if (!user.salt || !user.verifyToken) {
			toast.error('User encryption data not found');
			return false;
		}

		if (!newKey || !confirmKey) {
			toast.error('All Encryption fields are required');
			return false;
		}

		if (newKey !== confirmKey) {
			toast.error('New encryption keys do not match');
			return false;
		}

		const { salt, verifyToken } = generateSaltAndVerifyToken(newKey);

		setIsLoading(true);
		try {
			await resetEncryptionKeyMutation.mutateAsync({
				salt,
				verifyToken
			});
			setGlobalKey(newKey);
			updateUser({
				salt,
				verifyToken,
			});
			toast.success('Encryption Key updated successfully');
			return true;
		} catch (error) {
			toastError(error);
			return false;
		} finally {
			setIsLoading(false);
		}
	};

	if (isLoading) {
		return <Loading />;
	}

	if (resetKeyForm) {
		return (
			<EncryptionForm
				title="Reset Encryption Key"
				description="Reset your Encryption Key. This will erase all encrypted data on your cards."
				handleEncryption={handleEncryptionReset}
			>
				<>
					<Button type="submit" variant="destructive">
						Reset Encryption Key
					</Button>
					<Button
						type="button"
						onClick={() => setResetKeyForm(false)}
						variant="secondary"
					>
						cancel
					</Button>
				</>
			</EncryptionForm>
		);
	}

	return (
		<EncryptionForm
			title="Change Encryption Key"
			description="Update your Encryption Key for all of your cards."
			currentKeyActive={true}
			handleEncryption={handleEncryptionUpdate}
		>
			<>
				<Button type="submit">Update Encryption Key</Button>
				<Button
					type="button"
					variant="destructive"
					onClick={() => setResetKeyForm(true)}
				>
					Reset Encryption Key
				</Button>
			</>
		</EncryptionForm>
	);
};

export default EncryptionTab;
