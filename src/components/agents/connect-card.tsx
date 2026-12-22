"use client";

import { ExternalLink } from "lucide-react";
import { useSyncExternalStore } from "react";

import { CopyCode } from "@/components/agents/copy-code";
import { Button } from "@/components/ui/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { KEY_PLACEHOLDER, mcpClients } from "@/lib/mcp-clients";

/** The address of the page never changes while it is open. */
const NO_SUBSCRIBE = () => () => {};

/** Where this panel is open; empty in the server render, which cannot know. */
function usePanelOrigin(): string {
	return useSyncExternalStore(
		NO_SUBSCRIBE,
		() => window.location.origin,
		() => "",
	);
}

/** `token` is the key that is on the screen right now, if there is one. */
export function ConnectCard({ token }: { token?: string }) {
	const origin = usePanelOrigin();
	const clients = mcpClients(`${origin}/mcp`, token ?? KEY_PLACEHOLDER);

	return (
		<Card>
			<CardHeader>
				<CardTitle>2. Connect your assistant</CardTitle>
				<CardDescription>
					{token
						? "Choose your assistant. Your new key is already in the text to copy."
						: `Choose your assistant. Write your key in place of ${KEY_PLACEHOLDER}.`}
				</CardDescription>
			</CardHeader>
			<CardContent>
				<Tabs defaultValue={clients[0].id}>
					<TabsList className="max-w-full flex-wrap justify-start group-data-[orientation=horizontal]/tabs:h-auto">
						{clients.map((client) => (
							<TabsTrigger
								className="flex-none px-3 max-md:min-h-11"
								key={client.id}
								value={client.id}
							>
								{client.label}
							</TabsTrigger>
						))}
					</TabsList>
					{clients.map((client) => (
						<TabsContent className="space-y-5 pt-3" key={client.id} value={client.id}>
							{client.needsPublicAddress && !origin.startsWith("https:") && (
								<p className="text-amber-500 text-sm">
									{client.label} connects over the internet and cannot reach{" "}
									{origin}. It needs an address that starts with https and is
									open to the internet.
								</p>
							)}
							{client.steps.map((step) => (
								<div className="space-y-2" key={step.text}>
									<p className="text-sm">{step.text}</p>
									{step.link && (
										<Button asChild size="sm" variant="outline">
											<a href={step.link.href} rel="noreferrer" target="_blank">
												<ExternalLink />
												{step.link.label}
											</a>
										</Button>
									)}
									{step.code && (
										<CopyCode
											label={step.copyLabel ?? `the text for ${client.label}`}
											text={step.code}
										/>
									)}
								</div>
							))}
						</TabsContent>
					))}
				</Tabs>
				<p className="mt-5 text-muted-foreground text-sm">
					To check it, ask your assistant: &quot;List my apps in AppBoard&quot;. The
					list of keys below then shows when the key was last used. Your
					assistant keeps the key in its settings, so do not share them.
				</p>
			</CardContent>
		</Card>
	);
}
