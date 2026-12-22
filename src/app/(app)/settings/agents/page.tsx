"use client";

import { useEffect } from "react";

import { ConnectCard } from "@/components/agents/connect-card";
import { CopyCode } from "@/components/agents/copy-code";
import { CreateKeyCard } from "@/components/agents/create-key-card";
import { KeysCard } from "@/components/agents/keys-card";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";
import { useCreateApiKey } from "@/hooks/use-api-keys";

/**
 * Each one works with a "Drafts only" key. The last one asks for languages the
 * app has: the App Store refuses a text in one that the version does not have.
 */
const EXAMPLE_REQUESTS = [
	"Look at my app in AppBoard. Write a better title and subtitle, save them as a draft and give me the link.",
	"Which keywords of my app in AppBoard lost positions this month? Tell me what to change in the texts.",
	"Translate the English texts of my app in AppBoard into its other languages. Save them as drafts and give me the link.",
];

export default function SettingsAgentsPage() {
	const createKey = useCreateApiKey();
	const { reset } = createKey;

	useEffect(() => {
		// The browser may keep the page as it is and show it again with Back.
		const hideKey = () => reset();
		window.addEventListener("pagehide", hideKey);
		return () => window.removeEventListener("pagehide", hideKey);
	}, [reset]);

	return (
		<div className="mx-auto w-full max-w-4xl space-y-6 p-6 max-md:p-4 max-md:[&_[data-slot=button]]:min-h-11">
			<div>
				<h1 className="font-bold text-2xl tracking-tight">AI agents</h1>
				<p className="text-muted-foreground text-sm">
					Let an assistant like Claude or Codex work on your store texts. It
					saves drafts and gives you a link. You read the changes there and
					publish them.
				</p>
			</div>

			<Card>
				<CardHeader>
					<CardTitle>What you can ask</CardTitle>
					<CardDescription>
						Copy one of these into the chat after you connect your assistant.
					</CardDescription>
				</CardHeader>
				<CardContent className="space-y-3">
					{EXAMPLE_REQUESTS.map((request, index) => (
						<CopyCode
							className="font-sans"
							key={request}
							label={`example ${index + 1}`}
							text={request}
						/>
					))}
				</CardContent>
			</Card>

			<CreateKeyCard createKey={createKey} />
			<ConnectCard token={createKey.data?.token} />
			<KeysCard
				onRevoked={(id) => {
					if (id === createKey.data?.id) createKey.reset();
				}}
			/>
		</div>
	);
}
