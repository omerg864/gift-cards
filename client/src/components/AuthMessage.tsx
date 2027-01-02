import { Button } from './ui/button';
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from './ui/card';

type Props = { title: string; text: string; link: string; linkText: string };

/** A short message in the place of a form, with one way on. */
const AuthMessage = ({ title, text, link, linkText }: Props) => (
	<div className="container mx-auto flex items-center justify-center min-h-[calc(100vh-64px)] px-4 py-8">
		<Card className="w-full max-w-md">
			<CardHeader className="space-y-1">
				<CardTitle className="text-2xl text-center">{title}</CardTitle>
				<CardDescription className="text-center">{text}</CardDescription>
			</CardHeader>
			<CardContent>
				<Button asChild className="w-full">
					{/* Not a link of the router: the page starts again with whoever is logged in. */}
					<a href={link}>{linkText}</a>
				</Button>
			</CardContent>
		</Card>
	</div>
);

export default AuthMessage;
