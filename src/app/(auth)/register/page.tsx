import { redirect } from "next/navigation";

import { loginPath } from "@/lib/login-redirect";

export default async function RegisterPage({
	searchParams,
}: {
	searchParams: Promise<{ next?: string | string[] }>;
}) {
	const { next } = await searchParams;
	redirect(loginPath(next));
}
