"use client";

import {
	useMutation,
	useMutationState,
	useQuery,
	useQueryClient,
} from "@tanstack/react-query";
import { toast } from "sonner";

import { assertNoDraftSave } from "@/hooks/use-read-changes";
import { api } from "@/lib/api";
import { showReplacedTexts } from "@/lib/replaced-texts";
import { IPHONE_DUO_DISPLAY, storeDisplayType } from "@/lib/screenshot-editor";

export function usePublishSettings(appId: string) {
	return useQuery({
		enabled: !!appId,
		queryFn: () => api.publishing.publishSettings(appId),
		queryKey: ["publishing", appId, "settings"],
	});
}

export function useUpdatePublishSettings(appId: string) {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (data: { publishMode: string; publishScheduledAt?: string }) =>
			api.publishing.updatePublishSettings(appId, data),
		onSuccess: () => {
			queryClient.invalidateQueries({
				queryKey: ["publishing", appId, "settings"],
			});
		},
	});
}

export function usePushPreview(appId: string, enabled: boolean) {
	return useQuery({
		enabled: !!appId && enabled,
		queryFn: () => api.publishing.pushPreview(appId),
		queryKey: ["publishing", appId, "push-preview"],
		staleTime: 0,
	});
}

export function usePublishingOverview(appId: string) {
	return useQuery({
		enabled: !!appId,
		queryFn: () => api.publishing.overview(appId),
		queryKey: ["publishing", appId, "overview"],
		// The version editor writes drafts without telling this query.
		refetchOnMount: "always",
	});
}

/** `assertRead` comes from `useReadChanges`. */
export function usePublish(appId: string, assertRead: () => Promise<void>) {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: async (submitForReview?: boolean) => {
			await assertRead();
			assertNoDraftSave(queryClient, appId);
			// An "Undo" would now write a draft that this publish may not send.
			toast.dismiss();
			return api.publishing.publish(appId, { submitForReview });
		},
		onSuccess: () => {
			queryClient.invalidateQueries({ queryKey: ["listings", appId] });
			queryClient.invalidateQueries({ queryKey: ["assets", appId] });
			// Returned, so nothing can be thrown out of a list that is already live.
			return queryClient.invalidateQueries({ queryKey: ["publishing", appId] });
		},
	});
}

export function useVersionInfo(appId: string) {
	return useQuery({
		enabled: !!appId,
		queryFn: () => api.publishing.version(appId),
		queryKey: ["publishing", appId, "version"],
	});
}

export function useCreateVersion(appId: string) {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (versionString: string) =>
			api.publishing.createVersion(appId, versionString),
		onSuccess: () => {
			queryClient.invalidateQueries({ queryKey: ["publishing", appId] });
		},
	});
}

export function useVersions(appId: string, enabled = true) {
	return useQuery({
		enabled: !!appId && enabled,
		queryFn: () => api.publishing.versions(appId),
		queryKey: ["publishing", appId, "versions"],
	});
}

export function useVersionDetail(appId: string, versionId: string) {
	return useQuery({
		enabled: !!appId && !!versionId,
		queryFn: () => api.publishing.versionDetail(appId, versionId),
		queryKey: ["publishing", appId, "versions", versionId],
	});
}

export function useVersionScreenshots(appId: string, versionId: string) {
	return useQuery({
		enabled: !!appId && !!versionId,
		queryFn: () => api.publishing.versionScreenshots(appId, versionId),
		queryKey: ["publishing", appId, "versions", versionId, "screenshots"],
		select: (result) => result.screenshots,
	});
}

/**
 * Display types missing from the list above because the store did not answer,
 * each with the reason ("" when the backend does not give one).
 */
export function useUnavailableDisplayTypes(appId: string, versionId: string) {
	return useQuery({
		enabled: !!appId && !!versionId,
		queryFn: () => api.publishing.versionScreenshots(appId, versionId),
		queryKey: ["publishing", appId, "versions", versionId, "screenshots"],
		select: (result) =>
			new Map(
				(result.unavailableDisplayTypes ?? []).map((displayType) => [
					displayType,
					result.unavailableReasons?.[displayType] ?? "",
				]),
			),
	});
}

/**
 * The last iPhone Duo upload of each version. Apple gives such an image its
 * place only once it is processed, so these go one after another to keep the
 * order the user picked, also when the page is left and opened again.
 */
const duoUploads = new Map<string, Promise<unknown>>();

/** Uploads that would be lost with the browser tab. */
let openUploads = 0;
const warnBeforeUnload = (event: BeforeUnloadEvent) => event.preventDefault();

const uploadKey = (appId: string, versionId: string) => [
	"upload-screenshot",
	appId,
	versionId,
];

export function useUploadsInProgress(appId: string, versionId: string) {
	return useMutationState({
		filters: { mutationKey: uploadKey(appId, versionId), status: "pending" },
		select: (mutation) => mutation.mutationId,
	}).length;
}

export function useUploadScreenshot(appId: string, versionId: string) {
	const queryClient = useQueryClient();
	return useMutation({
		mutationKey: uploadKey(appId, versionId),
		onMutate: () => {
			openUploads++;
			window.addEventListener("beforeunload", warnBeforeUnload);
		},
		onSettled: () => {
			openUploads--;
			if (openUploads === 0) {
				window.removeEventListener("beforeunload", warnBeforeUnload);
			}
		},
		mutationFn: ({
			language,
			displayType,
			file,
			crop,
		}: {
			language: string;
			displayType: string;
			file: File;
			crop?: { x: number; y: number; width: number; height: number };
		}) => {
			const target = storeDisplayType(displayType);
			const send = () =>
				api.publishing.uploadScreenshot(
					appId,
					versionId,
					language,
					target,
					file,
					crop,
				);
			if (target !== IPHONE_DUO_DISPLAY) return send();
			const upload = (duoUploads.get(versionId) ?? Promise.resolve()).then(send);
			duoUploads.set(
				versionId,
				upload.catch(() => undefined),
			);
			return upload;
		},
		onSuccess: () => {
			queryClient.invalidateQueries({
				queryKey: ["publishing", appId, "versions", versionId, "screenshots"],
			});
		},
	});
}

export function useValidateScreenshot(appId: string) {
	return useMutation({
		mutationFn: ({ displayType, file }: { displayType: string; file: File }) =>
			api.publishing.validateScreenshot(appId, displayType, file),
	});
}

export function useDeleteScreenshot(appId: string, versionId: string) {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (screenshotId: string) =>
			api.publishing.deleteScreenshot(appId, screenshotId),
		onSuccess: () => {
			queryClient.invalidateQueries({
				queryKey: ["publishing", appId, "versions", versionId, "screenshots"],
			});
		},
	});
}

export function useReorderScreenshots(appId: string, versionId: string) {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: ({
			screenshotSetId,
			screenshotIds,
		}: {
			screenshotSetId: string;
			screenshotIds: string[];
		}) =>
			api.publishing.reorderScreenshots(appId, screenshotSetId, screenshotIds),
		onSuccess: () => {
			queryClient.invalidateQueries({
				queryKey: ["publishing", appId, "versions", versionId, "screenshots"],
			});
		},
	});
}

export function useDeleteAllScreenshots(appId: string, versionId: string) {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (screenshotSetId: string) =>
			api.publishing.deleteAllScreenshots(appId, screenshotSetId),
		// Some are gone from the store even when a later one was refused.
		onSettled: () => {
			queryClient.invalidateQueries({
				queryKey: ["publishing", appId, "versions", versionId, "screenshots"],
			});
		},
	});
}

export function useAddLocalization(appId: string, versionId: string) {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: ({
			locale,
			copyScreenshotsFrom,
		}: {
			locale: string;
			copyScreenshotsFrom?: string;
		}) =>
			api.publishing.addLocalization(
				appId,
				versionId,
				locale,
				copyScreenshotsFrom,
			),
		onSuccess: () => {
			queryClient.invalidateQueries({
				queryKey: ["publishing", appId, "versions", versionId],
			});
		},
	});
}

export function useAddLocalizationWithTranslation(
	appId: string,
	versionId: string,
) {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: ({
			locale,
			sourceLocale,
			copyScreenshotsFrom,
		}: {
			locale: string;
			sourceLocale: string;
			copyScreenshotsFrom?: string;
		}) =>
			api.publishing.addLocalizationWithTranslation(
				appId,
				versionId,
				locale,
				sourceLocale,
				copyScreenshotsFrom,
			),
		onSuccess: () => {
			queryClient.invalidateQueries({
				queryKey: ["publishing", appId, "versions", versionId],
			});
		},
	});
}

export function useUpdateLocalization(appId: string, versionId: string) {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: ({
			localizationId,
			data,
		}: {
			language: string;
			localizationId: string;
			data: Partial<{
				title: string;
				subtitle: string;
				description: string;
				keywords: string;
				whatsNew: string;
				promotionalText: string;
				marketingUrl: string;
				supportUrl: string;
				shortDescription: string;
				fullDescription: string;
			}>;
		}) =>
			api.publishing.updateLocalization(appId, versionId, localizationId, data),
		onSuccess: (result, { language }) => {
			showReplacedTexts(result.replacedListingDraft, {
				editor: "Text & keywords",
				language,
			});
			queryClient.invalidateQueries({
				queryKey: ["publishing", appId, "versions", versionId],
			});
			// Publish may be open already when a save ends, and it lists these texts.
			queryClient.invalidateQueries({
				queryKey: ["publishing", appId, "overview"],
			});
			return result;
		},
	});
}

export function useDeleteLocalization(appId: string, versionId: string) {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (localizationId: string) =>
			api.publishing.deleteLocalization(appId, versionId, localizationId),
		onSuccess: () => {
			queryClient.invalidateQueries({
				queryKey: ["publishing", appId, "versions", versionId],
			});
		},
	});
}

export function useSubmitForReview(appId: string) {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: () => api.publishing.submitReview(appId),
		onSuccess: () => {
			queryClient.invalidateQueries({ queryKey: ["publishing", appId] });
		},
	});
}

export function useUpdateCopyright(appId: string, versionId: string) {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (copyright: string) =>
			api.publishing.updateCopyright(appId, versionId, copyright),
		onSuccess: (result) => {
			queryClient.invalidateQueries({
				queryKey: ["publishing", appId, "versions", versionId],
			});
			return result;
		},
	});
}

export function useSyncVersions(appId: string) {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: () => api.publishing.syncVersions(appId),
		onSuccess: () => {
			queryClient.invalidateQueries({ queryKey: ["publishing", appId] });
		},
	});
}

export function usePublishLocalizations(appId: string, versionId: string) {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: () => api.publishing.publishLocalizations(appId, versionId),
		onSuccess: () => {
			queryClient.invalidateQueries({
				queryKey: ["publishing", appId, "versions", versionId],
			});
		},
	});
}

export function useReviewDetail(appId: string, versionId: string) {
	return useQuery({
		enabled: !!appId && !!versionId,
		queryFn: () => api.publishing.reviewDetail(appId, versionId),
		queryKey: ["publishing", appId, "versions", versionId, "review-detail"],
	});
}

export function useUpdateReviewDetail(appId: string, versionId: string) {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (
			data: Partial<{
				contactFirstName: string;
				contactLastName: string;
				contactPhone: string;
				contactEmail: string;
				demoAccountName: string;
				demoAccountPassword: string;
				demoAccountRequired: boolean;
				notes: string;
			}>,
		) => api.publishing.updateReviewDetail(appId, versionId, data),
		onSuccess: () => {
			queryClient.invalidateQueries({
				queryKey: ["publishing", appId, "versions", versionId, "review-detail"],
			});
		},
	});
}

export function useUploadReviewAttachment(appId: string, versionId: string) {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (file: File) =>
			api.publishing.uploadReviewAttachment(appId, versionId, file),
		onSuccess: () => {
			queryClient.invalidateQueries({
				queryKey: ["publishing", appId, "versions", versionId, "review-detail"],
			});
		},
	});
}

export function useSplitPreview(appId: string) {
	return useMutation({
		mutationFn: ({
			displayType,
			file,
			parts,
			targetHeight,
			targetWidth,
		}: {
			displayType: string;
			file: File;
			parts: number;
			targetHeight?: number;
			targetWidth?: number;
		}) =>
			api.publishing.splitPreview(
				appId,
				displayType,
				file,
				parts,
				targetWidth,
				targetHeight,
			),
	});
}

export function useSplitUploadScreenshots(appId: string, versionId: string) {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: ({
			language,
			displayType,
			file,
			parts,
			insertAt,
			targetHeight,
			targetWidth,
			crop,
		}: {
			language: string;
			displayType: string;
			file: File;
			parts: number;
			insertAt?: number;
			targetHeight?: number;
			targetWidth?: number;
			crop?: { x: number; y: number; width: number; height: number };
		}) =>
			api.publishing.splitUploadScreenshots(
				appId,
				versionId,
				language,
				storeDisplayType(displayType),
				file,
				parts,
				insertAt,
				targetWidth,
				targetHeight,
				crop,
			),
		onSuccess: () => {
			queryClient.invalidateQueries({
				queryKey: ["publishing", appId, "versions", versionId, "screenshots"],
			});
		},
	});
}

export function useCopyScreenshots(appId: string, versionId: string) {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: ({
			sourceLanguage,
			targetLanguage,
			displayType,
			copyLocalizations,
		}: {
			sourceLanguage: string;
			targetLanguage: string;
			displayType?: string;
			copyLocalizations?: boolean;
		}) =>
			api.publishing.copyScreenshots(
				appId,
				versionId,
				sourceLanguage,
				targetLanguage,
				displayType,
				copyLocalizations,
			),
		onSuccess: () => {
			queryClient.invalidateQueries({
				queryKey: ["publishing", appId, "versions", versionId, "screenshots"],
			});
			// Copying text localizations updates the target language draft, so the
			// version detail (titles/descriptions/keywords) must refetch too.
			queryClient.invalidateQueries({
				queryKey: ["publishing", appId, "versions", versionId],
			});
		},
	});
}

export function useDeleteReviewAttachment(appId: string, versionId: string) {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (attachmentId: string) =>
			api.publishing.deleteReviewAttachment(appId, attachmentId),
		onSuccess: () => {
			queryClient.invalidateQueries({
				queryKey: ["publishing", appId, "versions", versionId, "review-detail"],
			});
		},
	});
}
