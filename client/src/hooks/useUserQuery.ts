import { ROUTES } from '@shared/constants/routes';
import { ReencryptedCard, User } from '@shared/types/user.types';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { axiosClient, generateLink } from '../services/client';
import { CARD_QUERY_KEY } from './useCardQuery';

export const USER_QUERY_KEY = 'user';
export const PROFILE_QUERY_KEY = 'profile';

export const useGetUser = (id: string) => {
	return useQuery({
		queryKey: [USER_QUERY_KEY, id],
		queryFn: async () => {
			const response = await axiosClient.get<User>(
				generateLink({
					route: [ROUTES.USER.BASE, ROUTES.USER.GET_ONE],
					params: { id },
				})
			);
			return response.data;
		},
		enabled: !!id,
	});
};

export const fetchProfile = async () => {
	const response = await axiosClient.get<User>(
		generateLink({ route: [ROUTES.USER.BASE, ROUTES.USER.PROFILE] })
	);
	return response.data;
};

export const useUpdateUser = () => {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: async ({
			id,
			data,
		}: {
			id: string;
			data: Partial<User>;
		}) => {
			const response = await axiosClient.patch<User>(
				generateLink({
					route: [ROUTES.USER.BASE, ROUTES.USER.UPDATE],
					params: { id },
				}),
				data
			);
			return response.data;
		},
		onSuccess: (data) => {
			queryClient.invalidateQueries({
				queryKey: [USER_QUERY_KEY, data?.id],
			});
		},
	});
};

export const useUpdateProfile = () => {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: async ({ id, data }: { id: string; data: FormData }) => {
			const response = await axiosClient.patch(
				generateLink({
					route: [ROUTES.USER.BASE, ROUTES.USER.UPDATE],
					params: { id },
				}),
				data,
				{
					headers: {
						'Content-Type': 'multipart/form-data',
					},
				}
			);
			return response.data;
		},
		onSuccess: (data) => {
			queryClient.invalidateQueries({ queryKey: [PROFILE_QUERY_KEY] });
			queryClient.invalidateQueries({
				queryKey: [USER_QUERY_KEY, data?.id],
			});
		},
	});
};

export const useDeleteUser = () => {
	return useMutation({
		mutationFn: async (id: string) => {
			await axiosClient.delete(
				generateLink({
					route: [ROUTES.USER.BASE, ROUTES.USER.DELETE],
					params: { id },
				})
			);
		},
	});
};

export const useSetEncryptionKey = () => {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: async ({
			salt,
			verifyToken,
		}: {
			salt: string;
			verifyToken: string;
		}) => {
			const response = await axiosClient.post(
				generateLink({
					route: [
						ROUTES.USER.BASE,
						ROUTES.USER.CREATE_ENCRYPTION_KEY,
					],
				}),
				{
					salt,
					verifyToken,
				}
			);
			return response.data;
		},
		onSuccess: () => {
			queryClient.invalidateQueries({ queryKey: [USER_QUERY_KEY] });
		},
	});
};

export const useUpdateEncryptionKey = () => {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: async ({
			salt,
			verifyToken,
			cards,
		}: {
			salt: string;
			verifyToken: string;
			cards: ReencryptedCard[];
		}) => {
			const response = await axiosClient.patch(
				generateLink({
					route: [
						ROUTES.USER.BASE,
						ROUTES.USER.CHANGE_ENCRYPTION_KEY,
					],
				}),
				{
					salt,
					verifyToken,
					cards,
				}
			);
			return response.data;
		},
		onSuccess: () => {
			queryClient.invalidateQueries({ queryKey: [USER_QUERY_KEY] });
			queryClient.invalidateQueries({ queryKey: [CARD_QUERY_KEY] });
		},
	});
};

export const useResetEncryptionKey = () => {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: async ({
			salt,
			verifyToken,
		}: {
			salt: string;
			verifyToken: string;
		}) => {
			const response = await axiosClient.patch(
				generateLink({
					route: [ROUTES.USER.BASE, ROUTES.USER.RESET_ENCRYPTION_KEY],
				}),
				{
					salt,
					verifyToken,
				}
			);
			return response.data;
		},
		onSuccess: () => {
			queryClient.invalidateQueries({ queryKey: [USER_QUERY_KEY] });
			queryClient.invalidateQueries({ queryKey: [CARD_QUERY_KEY] });
		},
	});
};
