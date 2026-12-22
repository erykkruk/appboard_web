"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api } from "@/lib/api";

const API_KEYS = ["api-keys"];
const UNUSED_KEY_POLL_MS = 10_000;

export function useApiKeys() {
	return useQuery({
		queryFn: () => api.apiKeys.list(),
		queryKey: API_KEYS,
		// The page tells people to look here whether the assistant got through.
		refetchInterval: ({ state }) =>
			state.data?.some((key) => !key.lastUsedAt && !key.revokedAt)
				? UNUSED_KEY_POLL_MS
				: false,
	});
}

/**
 * `data` is the only copy of the whole key. No cache time, so it leaves the
 * memory of the page with `reset()` or when the page closes.
 */
export function useCreateApiKey() {
	const queryClient = useQueryClient();
	return useMutation({
		gcTime: 0,
		mutationFn: api.apiKeys.create,
		onSuccess: () => {
			queryClient.invalidateQueries({ queryKey: API_KEYS });
		},
	});
}

export function useRevokeApiKey() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: api.apiKeys.revoke,
		// Returned, so the dialog stays busy until the key has left the list. After
		// a failure as well: the key may be revoked already, from another device.
		onSettled: () => queryClient.invalidateQueries({ queryKey: API_KEYS }),
	});
}
