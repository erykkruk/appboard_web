"use client";

import { Copy } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * Text to paste somewhere else. It can hold an API key, so the box is marked
 * for the analytics client as one it must never read.
 */
export function CopyCode({
	className,
	label,
	text,
}: {
	className?: string;
	label: string;
	text: string;
}) {
	const copy = async () => {
		try {
			await navigator.clipboard.writeText(text);
			toast.success("Copied");
		} catch {
			toast.error("Could not copy. Select the text and copy it yourself.");
		}
	};

	return (
		<div className="ph-no-capture flex items-center justify-between gap-3 rounded-md border bg-muted/30 p-3 max-md:flex-col max-md:items-start">
			<pre
				className={cn(
					"min-w-0 select-all whitespace-pre-wrap font-mono text-sm wrap-anywhere",
					className,
				)}
			>
				{text}
			</pre>
			<Button aria-label={`Copy ${label}`} onClick={copy} size="sm" variant="outline">
				<Copy />
				Copy
			</Button>
		</div>
	);
}
