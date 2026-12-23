"use client";

import { AlertTriangle, KeyRound, Loader2 } from "lucide-react";
import { type FormEvent, useRef, useState } from "react";
import { toast } from "sonner";

import { CopyCode } from "@/components/agents/copy-code";
import { Button } from "@/components/ui/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import type { useCreateApiKey } from "@/hooks/use-api-keys";
import type { ApiKeyAccess } from "@/lib/types";

/** The backend's limit for the name of a key. */
const MAX_NAME_LENGTH = 255;

const ACCESS_OPTIONS: { hint: string; label: string; value: ApiKeyAccess }[] = [
	{
		hint: "The assistant reads your apps, writes drafts and tracks keywords. It cannot publish. You do that.",
		label: "Drafts only",
		value: "drafts",
	},
	{
		hint: "Everything you can do here except managing keys. The assistant can publish to the store and answer reviews without asking you.",
		label: "Full access",
		value: "full",
	},
];

/** Runs once, when the element appears. */
const focusOnce = (element: HTMLElement | null) => element?.focus();

interface CreateKeyCardProps {
	/** Holds the new key, which the connect card needs as well. */
	createKey: ReturnType<typeof useCreateApiKey>;
}

export function CreateKeyCard({ createKey }: CreateKeyCardProps) {
	const [name, setName] = useState("");
	const [access, setAccess] = useState<ApiKeyAccess>("drafts");
	const created = createKey.data;
	// The button is disabled a moment after the click, and a second click in
	// between would make a key that nobody ever sees.
	const isSending = useRef(false);

	const handleSubmit = async (event: FormEvent) => {
		event.preventDefault();
		if (isSending.current) return;
		isSending.current = true;
		try {
			await createKey.mutateAsync({ access, name: name.trim() });
			setName("");
			setAccess("drafts");
		} catch (error) {
			toast.error(
				error instanceof Error && error.message
					? error.message
					: "Could not create the key",
			);
		} finally {
			isSending.current = false;
		}
	};

	return (
		<Card>
			<CardHeader>
				<CardTitle>1. Create a key</CardTitle>
				<CardDescription>
					The key lets an assistant work in this workspace. Make one key for
					each assistant. Then you can revoke one and the others keep working.
				</CardDescription>
			</CardHeader>
			<CardContent>
				{created ? (
					<div className="space-y-4">
						<div
							className="space-y-1 outline-none"
							ref={focusOnce}
							tabIndex={-1}
						>
							<p className="font-medium text-sm wrap-anywhere">
								Copy the key for {created.name} now
							</p>
							<p className="text-muted-foreground text-sm">
								It will not be shown again. If you lose it, create a new one.
							</p>
						</div>
						<CopyCode label="the key" text={created.token} />
						{created.access === "drafts" ? (
							<p className="text-muted-foreground text-sm">
								With this key an assistant can prepare drafts. It cannot
								publish.
							</p>
						) : (
							<p className="flex items-start gap-2 text-amber-500 text-sm">
								<AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
								<span>
									{/* A server without this answer has no MCP address either. */}
									{!created.access &&
										"This server cannot limit keys yet, and the steps below do not work until it is updated. "}
									This key has full access. An assistant that has it can
									publish and answer reviews.
								</span>
							</p>
						)}
						<p className="text-muted-foreground text-sm">
							The instructions below already have this key in them.
						</p>
						<Button onClick={() => createKey.reset()} variant="outline">
							I saved the key, hide it
						</Button>
					</div>
				) : (
					<form className="space-y-5" onSubmit={handleSubmit}>
						<div className="space-y-2">
							<Label htmlFor="key-name">Name</Label>
							<Input
								autoComplete="off"
								className="max-md:h-11"
								id="key-name"
								maxLength={MAX_NAME_LENGTH}
								onChange={(e) => setName(e.target.value)}
								placeholder="For example: Claude on my laptop"
								value={name}
							/>
						</div>
						<div className="space-y-2">
							<p className="font-medium text-sm" id="key-access">
								What may it do?
							</p>
							<RadioGroup
								aria-labelledby="key-access"
								className="sm:grid-cols-2"
								onValueChange={(value) => setAccess(value as ApiKeyAccess)}
								value={access}
							>
								{ACCESS_OPTIONS.map((option) => (
									<Label
										className="cursor-pointer items-start gap-3 rounded-lg border p-3 has-[[data-state=checked]]:border-primary"
										htmlFor={`key-access-${option.value}`}
										key={option.value}
									>
										<RadioGroupItem
											className="mt-0.5"
											id={`key-access-${option.value}`}
											value={option.value}
										/>
										<span className="space-y-1">
											<span className="block">{option.label}</span>
											<span className="block font-normal text-muted-foreground leading-snug">
												{option.hint}
											</span>
										</span>
									</Label>
								))}
							</RadioGroup>
						</div>
						<Button disabled={!name.trim() || createKey.isPending} type="submit">
							{createKey.isPending ? (
								<Loader2 className="animate-spin" />
							) : (
								<KeyRound />
							)}
							Create key
						</Button>
					</form>
				)}
			</CardContent>
		</Card>
	);
}
