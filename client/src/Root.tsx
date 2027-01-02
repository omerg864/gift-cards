import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { ThemeProvider } from './components/theme-provider';
import { EncryptionProvider } from './context/EncryptionContext';
import { asyncStoragePersister } from './services/api-cache';
import { queryClient } from './services/client';

/** The app with everything that it needs around it. */
export const Root = () => (
	<PersistQueryClientProvider
		client={queryClient}
		persistOptions={{ persister: asyncStoragePersister }}
	>
		<BrowserRouter>
			<EncryptionProvider>
				<ThemeProvider
					attribute="class"
					defaultTheme="dark"
					enableSystem
					disableTransitionOnChange
					storageKey="vite-ui-theme"
				>
					<App />
				</ThemeProvider>
			</EncryptionProvider>
		</BrowserRouter>
	</PersistQueryClientProvider>
);
