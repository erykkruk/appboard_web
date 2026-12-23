export type StoreType =
	| "google_play"
	| "app_store"
	| "huawei_appgallery"
	| "amazon_appstore"
	| "samsung_galaxy"
	| "xiaomi_getapps"
	| "rustore"
	| "onestore";

export type StoreConnectionMode = "api" | "public";

export interface Store {
	id: string;
	type: StoreType;
	name: string;
	status: string;
	connectionMode: StoreConnectionMode;
	createdAt: string;
	lastSyncedAt: string | null;
	capabilities: string[];
	/** Google Play only: Play Console bulk-report bucket (pubsite_prod_...). Missing on servers older than 0.22.0. */
	playReportsBucket?: string | null;
}

export interface ConnectStoreResponse {
	store: Store;
	syncedApps: number;
	warnings: string[];
	capabilities: string[];
}

// ============ Store Capabilities ============

export type StoreCapabilityId =
	| "listings"
	| "assets"
	| "reviews"
	| "publishing"
	| "purchases"
	| "age_rating"
	| "categories"
	| "privacy";

export interface StoreCapabilityDefinition {
	id: StoreCapabilityId;
	storeType: StoreType;
	name: string;
	description: string;
	core: boolean;
	wired: boolean;
	consoleOnly: boolean;
	gateable: boolean;
	dependsOn: string[];
	consoleRoles: string[];
	gcpApis: string[];
}

export interface StoreSetupInfo {
	storeType: StoreType;
	baseGcpApis: string[];
	baseNote: string;
}

export interface CapabilityCatalog {
	capabilities: StoreCapabilityDefinition[];
	setup: Record<StoreType, StoreSetupInfo>;
}

export interface StoreCapabilities {
	storeType: StoreType;
	capabilities: string[];
}

export type CapabilityAccessStatus =
	| "granted"
	| "missing"
	| "unsupported"
	| "unknown"
	| "error";

export interface CapabilityAccessResult {
	id: string;
	status: CapabilityAccessStatus;
	detail?: string;
}

export interface CapabilityAccessReport {
	storeType: StoreType;
	results: CapabilityAccessResult[];
}

export type Platform = "android" | "ios";

/**
 * Form factors an app's store record serves. Apple TV is a device of the iOS
 * App Store record; an Android TV build is its own Play package with ["tv"].
 */
export type AppDevice = "phone" | "tablet" | "tv";
export const APP_DEVICES: readonly AppDevice[] = ["phone", "tablet", "tv"];

export interface App {
	id: string;
	storeId: string;
	platform: Platform;
	/** Missing on responses from servers older than 0.19.0: treat as ["phone"]. */
	devices?: AppDevice[];
	name: string;
	bundleId: string;
	externalId?: string;
	iconUrl: string | null;
	status?: string;
	createdAt?: string;
	updatedAt?: string;
	lastSyncedAt: string | null;
	rawData?: {
		publicCountry?: string;
		/** Set by POST /apps: the app exists only in AppBoard, no store listing yet. */
		notInStore?: boolean;
		/** What the public store page says: the real rating and the live version. */
		storeFacts?: {
			rating?: number;
			ratingsCount?: number;
			releaseNotes?: string;
			updatedAt?: string;
			version?: string;
		};
	} | null;
	store?: {
		id: string;
		name: string;
		type: string;
		connectionMode?: StoreConnectionMode;
	};
}

export interface ImportAppInput {
	url?: string;
	platform?: Platform;
	externalId?: string;
	country?: string;
}

export interface ImportAppResponse {
	app: App;
	created: boolean;
}

export interface Listing {
	id: string;
	appId: string;
	language: string;
	title: string;
	shortDesc: string;
	fullDesc: string;
	whatsNew: string;
	keywords: string;
	promoText: string;
	videoUrl: string;
	source: string;
	isDirty: boolean;
	doNotTranslateFields: string[] | null;
	translationInstructions: string | null;
	[key: string]: string | string[] | boolean | null;
}

export interface Asset {
	id: string;
	appId: string;
	language: string;
	deviceType: string;
	assetType: string;
	url: string;
	sortOrder: number;
	width: number;
	height: number;
	fileSize?: number;
	externalId?: string;
}

export interface Review {
	id: string;
	appId: string;
	externalId: string;
	storeType: string;
	authorName: string;
	rating: number;
	title?: string;
	body: string;
	language?: string;
	appVersion?: string;
	device?: string;
	replyText?: string;
	repliedAt?: string;
	reviewDate: string;
	territory?: string;
	/** Name of the app record the review belongs to (group view). */
	appName?: string;
	/** Whether a reply can be sent from AppBoard (store API connected). */
	canReply?: boolean;
	/** Storefront country, lower-case ISO alpha-2, when the store says. */
	country?: string | null;
}

export type ReviewScope = "app" | "group";

export interface ReviewList {
	reviews: Review[];
	/** Countries the reviews of the scope come from (filter options). */
	countries: string[];
}

export type RatingStoreType = "app_store" | "google_play";

export type RatingHistogram = Record<"1" | "2" | "3" | "4" | "5", number>;

export interface CountryRatingSummary {
	country: string;
	average: number | null;
	ratingCount: number;
	writtenReviews: number;
	histogram: RatingHistogram | null;
	fetchedAt: string;
}

export interface StoreRatingSummary {
	storeType: RatingStoreType;
	average: number | null;
	/** Every star rating, star-only ones included. */
	ratingCount: number;
	/** Ratings with text, as the store counts them. */
	writtenReviews: number;
	/** Reviews AppBoard has synced for this store. */
	syncedReviews: number;
	histogram: RatingHistogram | null;
	fetchedAt: string | null;
	countries: CountryRatingSummary[];
}

export interface RatingsSummary {
	scope: ReviewScope;
	group: { id: string; name: string } | null;
	apps: {
		appId: string;
		name: string;
		platform: string;
		storeType: string;
		devices: string[];
		externalId: string;
		lastRefreshedAt: string | null;
	}[];
	stores: StoreRatingSummary[];
	total: { average: number | null; ratingCount: number; writtenReviews: number };
	fetchedAt: string | null;
	refreshing: boolean;
}

export interface ReviewStats {
	averageRating: number;
	totalReviews: number;
	distribution: Record<number, number>;
	noReplyCount: number;
	/** The store's own average over every star rating, text or not. */
	storeRating?: number | null;
	storeRatingsCount?: number | null;
}

export interface HistoryEntry {
	id: string;
	appId: string;
	listingId?: string;
	language: string;
	field: string;
	oldValue?: string;
	newValue?: string;
	publishedAt?: string;
	createdAt: string;
}

export type FeatureKey =
	| "LISTINGS"
	| "SCREENSHOTS"
	| "PUBLISHING"
	| "REVIEWS"
	| "AI"
	| "PURCHASES"
	| "ASO_PROFILE"
	| "AGE_RATING"
	| "PRIVACY"
	| "HISTORY"
	| "GROUPS"
	| "MONETIZATION_CHAT"
	| "MULTI_STORE"
	| "RESEARCH";

export interface FeatureDefinition {
	key: FeatureKey;
	name: string;
	description: string;
	defaultEnabled: boolean;
	dependsOn?: FeatureKey[];
}

export interface FeaturesResponse {
	definitions: FeatureDefinition[];
	features: Record<FeatureKey, boolean>;
}

export interface ListingDiffField {
	field: string;
	oldValue: string | null;
	newValue: string | null;
}

export interface ListingDiff {
	/** The store has no texts in this language. */
	isNewLanguage?: boolean;
	language: string;
	fields: ListingDiffField[];
}

export interface AsoProfile {
	id: string;
	appId: string;
	createdAt: string;
	updatedAt: string;

	// Required: Core Information
	category: string | null;
	differentiator: string | null;
	keyFeatures: string[] | null;
	mainBenefit: string | null;
	oneLiner: string | null;
	problem: string | null;

	// Optional A: Audience
	painPoints: string[] | null;
	targetAudience: string | null;
	userLanguage: string | null;

	// Optional B: Competitors
	competitiveAdvantage: string | null;
	competitors: string[] | null;
	positioning: string | null;

	// Optional C: Tone & Branding
	brandVoiceExample: string | null;
	tone: string | null;
	wordsToAvoid: string[] | null;
	wordsToInclude: string[] | null;

	// Optional D: Social Proof
	awards: string[] | null;
	downloadCount: string | null;
	pressQuotes: string[] | null;
	testimonials: string[] | null;

	// Optional E: Product Details
	freeFeatures: string[] | null;
	premiumFeatures: string[] | null;
	price: string | null;
	pricingModel: string | null;

	// Optional F: Keywords
	excludeKeywords: string[] | null;
	longTailKeywords: string[] | null;
	mustIncludeKeywords: string[] | null;
}

export type AsoProfileInput = Omit<
	AsoProfile,
	"id" | "appId" | "createdAt" | "updatedAt"
>;

export interface Settings {
	openrouter_api_key?: string;
	ai_model_generate?: string;
	ai_model_rephrase?: string;
	ai_model_research?: string;
	ai_temperature?: string;
	primary_territory?: string;
	[key: string]: string | undefined;
}

export interface AiResponse {
	result: string;
	model: string;
	mock: boolean;
}

export interface ConnectStoreData {
	name: string;
	type: StoreType;
	credentials: Record<string, string | boolean | string[]>;
	capabilities?: string[];
}

export interface SettingRow {
	id: string;
	key: string;
	value: string | null;
	isEncrypted: boolean;
}

export interface TranslateRequest {
	text: string;
	targetLanguages: string[];
}

export interface TranslateLocalizationRequest {
	appId: string;
	appName: string;
	platform: string;
	fields: Record<string, string>;
	sourceLanguage: string;
	targetLanguage: string;
}

export interface GenerateDescriptionRequest {
	prompt: string;
	appName: string;
	platform: StoreType;
}

export interface SuggestKeywordsRequest {
	description: string;
	platform: StoreType;
	language: string;
}

export interface DraftReplyRequest {
	reviewText: string;
	rating: number;
	appName: string;
}

export interface GenerateReleaseNotesRequest {
	changes: string;
	appName: string;
}

export interface GeneratePrivacyRequest {
	appName: string;
	description: string;
	platform?: "ios" | "android";
}

export type ListingFieldName =
	| "title"
	| "subtitle"
	| "shortDescription"
	| "description"
	| "fullDescription"
	| "keywords"
	| "promotionalText"
	| "whatsNew";

export type PurchaseFieldName =
	| "purchaseName"
	| "purchaseDescription"
	| "reviewNotes"
	| "productId"
	| "groupName"
	| "groupDescription";

export interface GeneratePurchaseFieldRequest {
	appId: string;
	field: PurchaseFieldName;
	context: {
		appName: string;
		productType?: string;
		productName?: string;
		groupName?: string;
		duration?: string;
		bundleId?: string;
	};
	currentValue?: string;
	language?: string;
}

export interface GenerateListingFieldRequest {
	appId: string;
	appName: string;
	currentValue?: string;
	field: ListingFieldName;
	language: string;
	platform: string;
}

/** "drafts" prepares texts and cannot publish, "full" does what a person does here. */
export type ApiKeyAccess = "drafts" | "full";

export interface ApiKey {
	/** Missing while the backend is older than this panel: such a key is full. */
	access?: ApiKeyAccess;
	createdAt: string;
	id: string;
	lastUsedAt: string | null;
	name: string;
	/** The first characters of the key, all that can be shown again. */
	prefix: string;
	revokedAt: string | null;
}

export interface CreatedApiKey
	extends Pick<ApiKey, "access" | "id" | "name" | "prefix"> {
	/** The whole key. No other answer has it. */
	token: string;
}

/** One text that differs from the store. `source` names the draft it sits in. */
export interface PublishingDiff extends ListingDiffField {
	/** "version" = the App Store version editor, "listing" = the listing draft. */
	source: "listing" | "version";
}

export interface UndoListing {
	/** The fields that were older texts (`isLeftover`) and are again. */
	leftoverFields: string[];
}

export interface PendingListingChange {
	/** Missing while the backend is older than this panel. */
	diffs?: PublishingDiff[];
	fields: string[];
	/**
	 * Texts that wait since before Push to App Store sent listing texts, so they
	 * may be out of date. The newer texts of the language are an entry of their own.
	 */
	isLeftover?: boolean;
	/** The store has no texts in this language. */
	isNewLanguage?: boolean;
	language: string;
}

export interface PublishingOverview {
	listings: {
		count: number;
		changes: PendingListingChange[];
	};
	assets: {
		count: number;
		added: number;
		removed: number;
	};
	hasPendingChanges: boolean;
	version: {
		versionString: string;
		state: string;
		isEditable: boolean;
		suggestedVersion: string | null;
	} | null;
}

export interface PushPreview {
	ageRating: {
		appleRating?: string | null;
		configured: boolean;
		googleRating?: string | null;
		presetId?: string;
	};
	assets: {
		added: number;
		count: number;
		removed: number;
	};
	categories: {
		primaryCategory: string | null;
		secondaryCategory: string | null;
	} | null;
	isIos: boolean;
	listings: {
		changes: PendingListingChange[];
		count: number;
	};
	privacy: {
		configured: boolean;
		dataCollectionCount?: number;
		templateId?: string;
		trackingEnabled?: boolean;
	};
	purchases: {
		groupCount: number;
		localizationCount: number;
		priceCount: number;
		purchaseCount: number;
	};
	version: {
		isEditable: boolean;
		state: string;
		suggestedVersion: string | null;
		versionString: string;
	} | null;
}

export interface PublishReportItem {
	kind: "asset" | "listing" | "localization";
	ref: string;
	status: "published" | "failed";
	error?: string;
}

export interface PublishResult {
	listings: { published: number };
	assets: { published: number };
	versionLocalizations?: { published: number; errors?: string[] };
	report?: PublishReportItem[];
}

export interface VersionInfo {
	versionString: string;
	state: string;
	isEditable: boolean;
}

export interface AppVersion {
	id: string;
	versionString: string;
	state: string;
	isEditable: boolean;
}

export interface VersionLocalization {
	localizationId: string;
	language: string;
	title: string;
	subtitle: string;
	description: string;
	keywords: string;
	whatsNew?: string;
	promotionalText?: string;
	marketingUrl?: string;
	supportUrl?: string;
	shortDescription?: string;
	fullDescription?: string;
	isDirty?: boolean;
}

export interface VersionDetail {
	versionId: string;
	versionString: string;
	state: string;
	copyright: string;
	localizations: VersionLocalization[];
	source?: "live" | "cache";
}

/** Unsent texts by listing field. */
export type ReplacedTexts = Record<string, string>;

export interface UpdateLocalizationResult {
	/** Texts that waited in the listing draft and are gone now. */
	replacedListingDraft?: ReplacedTexts;
	updated: boolean;
	savedLocally?: boolean;
}

export interface SavedListingDraft {
	/** Fields an undo left alone: somebody has saved another text since. */
	changedSince?: string[];
	/** The language is gone: its last text was cleared and the store has none. */
	isRemoved?: true;
	listing: Listing;
	/** Texts that waited in the version editor and are gone now. */
	replacedVersionDraft?: ReplacedTexts;
}

export interface UpdateCopyrightResult {
	updated: boolean;
	savedLocally?: boolean;
}

export interface SyncVersionsResult {
	source: "live" | "cache";
	synced: number;
}

export interface PublishLocalizationsResult {
	published: number;
	errors?: string[];
	error?: string;
	savedLocally?: boolean;
}

export interface ReviewAttachment {
	id: string;
	fileName: string;
	fileSize: number;
	url: string;
}

export interface AppReviewDetail {
	reviewDetailId: string;
	contactFirstName: string;
	contactLastName: string;
	contactPhone: string;
	contactEmail: string;
	demoAccountName: string;
	demoAccountPassword: string;
	demoAccountRequired: boolean;
	notes: string;
	attachments: ReviewAttachment[];
}

/** Part of the answer when a language is added with the screenshots of another. */
export interface ScreenshotsCopyOutcome {
	screenshotsCopied?: number;
	screenshotsCopyError?: boolean;
	screenshotsCopyReason?: string;
}

export interface VersionScreenshots {
	screenshots: VersionScreenshot[];
	/** Display types the store did not answer for: unknown, not empty. */
	unavailableDisplayTypes?: string[];
	/** Why, by display type. */
	unavailableReasons?: Record<string, string>;
}

export interface VersionScreenshot {
	externalId: string;
	language: string;
	deviceType: string;
	displayType: string;
	screenshotSetId: string;
	url: string;
	width: number | null;
	height: number | null;
}

// Screenshot dimension validation (pre-upload /validate endpoint response)
export interface ScreenshotValidationResult {
	displayType: string;
	displayTypeName: string;
	providedDimensions: [number, number];
	supportedDimensions: [number, number][];
	suggestion: string;
	valid: boolean;
}

// Shape of `ApiError.data` when an upload fails with code
// "INVALID_SCREENSHOT_DIMENSIONS" (HTTP 422). Mirrors the backend error payload.
export interface ScreenshotDimensionErrorData {
	displayType: string;
	displayTypeName: string;
	info: string;
	providedDimensions: [number, number];
	suggestion: string;
	supportedDimensions: [number, number][];
}

// Screenshot editor scene (browser-based canvas editor).
// `SceneData` mirrors the backend `jsonb` shape stored per scene — the frontend
// owns rendering/export, the backend persists this object intact.
export type SceneBackgroundType = "color" | "gradient" | "image";
export type SceneTextAlign = "left" | "center" | "right";
export type SceneScreenshotFit = "cover" | "contain";
/** How a background image fills the canvas. Superset of {@link SceneScreenshotFit}. */
export type SceneBackgroundFit = "cover" | "contain" | "stretch";
export type SceneDeviceFrame =
	| "iphone"
	| "iphone-duo"
	| "iphone-duo-open"
	| "iphone-duo-open-upright"
	| "android"
	| "ipad"
	| "android-tablet"
	| "apple-watch"
	| "laptop"
	| "none";
/** Device frame body color. Defaults per platform (iPhone→silver, Android→black). */
export type SceneDeviceColor = "black" | "silver";
/**
 * Device rendering style: "realistic" draws metallic rails and platform
 * details; "clay" draws a flat matte body in an arbitrary color (clayColor);
 * "photo" composites the screenshot into a photographic Apple product bezel
 * (see `bezelId`); "3d" renders a true GLB model with WebGL (see `modelId`).
 */
export type SceneDeviceStyle = "realistic" | "clay" | "photo" | "3d";

/** Gradient shape: linear (legacy default), radial or a soft multi-blob mesh. */
export type SceneGradientType = "linear" | "radial" | "mesh";

export type SceneBackgroundPatternType =
	| "dots"
	| "grid"
	| "diagonal"
	| "waves"
	| "rings"
	| "noise"
	| "topo"
	| "dunes";

/** Decorative procedural pattern drawn over the base background fill. */
export interface SceneBackgroundPattern {
	type: SceneBackgroundPatternType;
	color: string;
	/** 0..1 overlay opacity. */
	opacity: number;
	/** Pattern density multiplier (~0.5 fine .. 3 chunky). */
	scale: number;
}

export interface SceneBackground {
	type: SceneBackgroundType;
	value: string;
	gradient?: { from: string; to: string; angle: number };
	/** Gradient shape (gradient type only). Defaults to "linear". */
	gradientType?: SceneGradientType;
	/** Optional middle gradient stop (linear/radial only). */
	via?: string;
	/** Blob colors for the "mesh" gradient (2–5 colors over `gradient.from`). */
	mesh?: string[];
	/** Optional procedural pattern overlay drawn over any background type. */
	pattern?: SceneBackgroundPattern;
	/** Image fill mode (image type only). Defaults to "cover". */
	fit?: SceneBackgroundFit;
	/**
	 * Focal offsets (-1..1, default 0) used in "cover" mode to pick which part
	 * of the image survives the crop (poor-man's crop panning).
	 */
	offsetX?: number;
	offsetY?: number;
}

export interface SceneDevice {
	frame: SceneDeviceFrame;
	scale: number;
	offsetX: number;
	offsetY: number;
	rotation?: number;
	/** Frame body color. Defaults to silver for iPhone, black for Android. */
	color?: SceneDeviceColor;
	/**
	 * 3D tilt in degrees around the horizontal (X) and vertical (Y) axes.
	 * Rendered as a perspective warp of the flat device render; 0/undefined
	 * keeps the legacy flat look, so old scenes render unchanged.
	 */
	rotationX?: number;
	rotationY?: number;
	/** Rendering style. Defaults to "realistic" (legacy scenes). */
	style?: SceneDeviceStyle;
	/** Flat body color used when style is "clay". */
	clayColor?: string;
	/** Photographic bezel id from the DEVICE_BEZELS catalog ("photo" style). */
	bezelId?: string;
	/** 3D model id from the DEVICE_MODELS catalog ("3d" style). */
	modelId?: string;
	/** Soft elliptical shadow on the "floor" under the device. */
	groundShadow?: boolean;
	/** Diagonal glass reflection over the screen. */
	glare?: boolean;
}

export interface SceneScreenshot {
	assetId?: string;
	url?: string;
	fit?: SceneScreenshotFit;
}

/**
 * An additional device mockup layer. The scene's primary `device` +
 * `screenshot` pair stays as-is (backward compatible); extra devices carry
 * their own screenshot inline and support the same styles as the primary
 * device (3d/realistic/clay). Only "photo" is not offered for extras (it
 * falls back to the drawn look).
 */
export interface SceneExtraDevice extends SceneDevice {
	id: string;
	/** This device's own screenshot (dataURL or remote URL). */
	screenshotUrl?: string;
	screenshotFit?: SceneScreenshotFit;
}

export interface SceneTextLayer {
	id: string;
	text: string;
	x: number;
	y: number;
	fontFamily: string;
	fontSize: number;
	color: string;
	align: SceneTextAlign;
	weight?: number;
	/** Optional background color drawn as a rounded panel behind the text. */
	bg?: string;
	/** Optional text outline (both must be set for the stroke to draw). */
	strokeColor?: string;
	strokeWidth?: number;
	/**
	 * Optional drop shadow. Offsets are scene-space pixels (positive Y = shadow
	 * below the text). The shadow draws when a color is set.
	 */
	shadowColor?: string;
	shadowOffsetX?: number;
	shadowOffsetY?: number;
	shadowBlur?: number;
	/**
	 * When true, this layer's text is kept verbatim across language variants
	 * (e.g. brand names, prices). Persisted inside the opaque `jsonb` scene, so
	 * no backend migration is needed.
	 */
	doNotTranslate?: boolean;
	/** Gradient text fill (overrides `color` when set). Drawn top→bottom. */
	gradient?: { from: string; to: string };
	/** Marker-style highlight bar drawn behind each text line. */
	highlight?: string;
	/** Extra spacing between glyphs in px (canvas letterSpacing). */
	letterSpacing?: number;
	/** Line height as a multiple of fontSize. Defaults to 1.2. */
	lineHeight?: number;
	/**
	 * Arc curvature in degrees (-180..180). The text bends along a circle
	 * spanning this many degrees: positive arches upward, negative downward,
	 * 0/undefined renders straight (legacy).
	 */
	curve?: number;
	/**
	 * Second text color applied to the words listed in `accentWords` — lets a
	 * single line mix colors ("Make **precise** loops"). Ignored while a
	 * gradient fill or curve is active.
	 */
	accentColor?: string;
	/** Comma-separated words to paint with `accentColor` (case-insensitive). */
	accentWords?: string;
	/**
	 * Locked layers are skipped by canvas dragging and by "apply style to all"
	 * — the reddit-requested way to protect finished texts from bulk edits.
	 * They stay selectable from the layers list.
	 */
	locked?: boolean;
}

export type SceneAnnotationType =
	| "callout"
	| "badge"
	| "label"
	| "laurel"
	| "review";

/**
 * Properties shared by every annotation variant. Positions (`x`/`y`) are
 * normalized (0..1) fractions of the scene, mirroring {@link SceneTextLayer},
 * so annotations survive a change of target dimensions. Color/font props are
 * named consistently with text layers (`color` = text color, `fontSize`,
 * `weight`) for a uniform properties panel.
 */
interface SceneAnnotationBase {
	id: string;
	text: string;
	/** Normalized (0..1) anchor position of the annotation box. */
	x: number;
	y: number;
	fontSize: number;
	/** Text color. */
	color: string;
	/** Background fill color of the pill/bubble/label. */
	bg: string;
	weight?: number;
	fontFamily?: string;
	/**
	 * When true, the text is kept verbatim across language variants (e.g. a "NEW"
	 * badge or a brand name). Persisted in the opaque `jsonb` scene — no backend
	 * migration needed. Mirrors {@link SceneTextLayer.doNotTranslate}.
	 */
	doNotTranslate?: boolean;
	/** Optional border stroke around the pill/bubble/card (both required). */
	borderColor?: string;
	borderWidth?: number;
	/**
	 * Corner radius override as a multiple of fontSize (0 = sharp). Defaults
	 * per annotation type when unset (pill for badges, soft for labels).
	 */
	cornerRadius?: number;
}

/** A text bubble with a pointer/tail aimed at a target point on the scene. */
export interface SceneCalloutAnnotation extends SceneAnnotationBase {
	type: "callout";
	/** Normalized (0..1) point the tail points toward. */
	targetX: number;
	targetY: number;
}

/** A pill-shaped badge with text. */
export interface SceneBadgeAnnotation extends SceneAnnotationBase {
	type: "badge";
}

/** A simple text label with an optional background. */
export interface SceneLabelAnnotation extends SceneAnnotationBase {
	type: "label";
	/** When false, the label is drawn without a background fill. */
	showBackground?: boolean;
}

/**
 * Award/featured laurel: mirrored wreath branches around up to three lines of
 * text ("2026" / "Finalist" / "Design Award"). `text` is the main middle line.
 */
export interface SceneLaurelAnnotation extends SceneAnnotationBase {
	type: "laurel";
	/** Small line above the main text (e.g. a year). */
	textTop?: string;
	/** Small line below the main text (e.g. "Design Award"). */
	textBottom?: string;
}

/**
 * Review/testimonial card: big quote mark, the quote (`text`), a star row and
 * an author line — the App Store social-proof classic.
 */
export interface SceneReviewAnnotation extends SceneAnnotationBase {
	type: "review";
	/** Attribution line under the stars (e.g. "Mark — App Reviewer"). */
	author?: string;
	/** Star count 0–5 (0 hides the row). Defaults to 5. */
	stars?: number;
	/** Show the big decorative quote mark above the text. Defaults to true. */
	showQuoteMark?: boolean;
	/** When true, draw the rounded card background (`bg`). */
	showBackground?: boolean;
}

/**
 * A user-uploaded image layer (logo, sticker, arrow…). Unlike text annotations
 * it has no text/font props; `width` is a normalized (0..1) fraction of the
 * scene width and the height follows the image's natural aspect ratio.
 */
export interface SceneImageAnnotation {
	type: "image";
	id: string;
	/** Normalized (0..1) center position of the image box. */
	x: number;
	y: number;
	/** Normalized (0..1) width as a fraction of scene width. */
	width: number;
	/** Image source: dataURL (uploaded) or remote URL. */
	url: string;
	/** 0..1 opacity, default 1. */
	opacity?: number;
	/** Rotation in degrees, default 0. */
	rotation?: number;
	/**
	 * Natural aspect ratio (height / width), captured at upload time so the
	 * hit-test box matches the rendered box before the image is decoded.
	 */
	aspect?: number;
}

/** Hand-drawn decorative shape variants. */
export type SceneShapeKind =
	| "arrow"
	| "underline"
	| "squiggle"
	| "circle"
	| "sparkle"
	| "star"
	| "rating"
	| "heart"
	| "check"
	| "blob";

/**
 * A decorative vector shape (hand-drawn arrow, marker underline, squiggle,
 * circled emphasis, sparkles…) rendered procedurally — no image asset needed.
 * Positions/width are normalized (0..1) like other annotations.
 */
export interface SceneShapeAnnotation {
	type: "shape";
	id: string;
	shape: SceneShapeKind;
	/** Normalized (0..1) center position. */
	x: number;
	y: number;
	/** Normalized (0..1) width as a fraction of scene width. */
	width: number;
	color: string;
	/** Stroke thickness in scene px (stroked shapes only). */
	strokeWidth?: number;
	/** Rotation in degrees, default 0. */
	rotation?: number;
	/** 0..1 opacity, default 1. */
	opacity?: number;
	/** Mirror horizontally (e.g. flip an arrow's direction). */
	flip?: boolean;
}

/** Text-bearing annotation variants (everything except image layers). */
export type SceneTextAnnotation =
	| SceneCalloutAnnotation
	| SceneBadgeAnnotation
	| SceneLabelAnnotation
	| SceneLaurelAnnotation
	| SceneReviewAnnotation;

export type SceneAnnotation =
	| SceneTextAnnotation
	| SceneImageAnnotation
	| SceneShapeAnnotation;

/** A custom font uploaded by the user, embedded in the scene as a dataURL. */
export interface SceneCustomFont {
	family: string;
	dataUrl: string;
}

export interface SceneData {
	width: number;
	height: number;
	background: SceneBackground;
	device?: SceneDevice;
	/** Additional device mockups drawn above the primary one. */
	extraDevices?: SceneExtraDevice[];
	screenshot?: SceneScreenshot;
	textLayers: SceneTextLayer[];
	annotations?: SceneAnnotation[];
	/** User-uploaded fonts referenced by text layers/annotations. */
	customFonts?: SceneCustomFont[];
	/**
	 * Google Fonts families referenced by text layers/annotations, loaded
	 * dynamically from fonts.googleapis.com. Persisted in the opaque `jsonb`
	 * scene — no backend migration needed.
	 */
	googleFonts?: string[];
	/**
	 * Panorama panel count (default 1). When > 1 the scene is one wide canvas
	 * spanning N store screenshots (`width` = target width × panels); export
	 * splits it back into N images. Persisted in the opaque `jsonb` scene.
	 */
	panels?: number;
}

export interface ScreenshotScene {
	id: string;
	appId: string;
	assetId: string | null;
	displayType: string;
	language: string;
	name: string;
	scene: SceneData;
	sortOrder: number;
	createdAt: string;
	updatedAt: string;
}

// Privacy Declaration
export interface DataCollectionItem {
	category: string;
	collected?: boolean;
	dataType: string;
	ephemeral?: boolean;
	linked: boolean;
	purposes: string[];
	required?: boolean;
	shared?: boolean;
	tracking: boolean;
}

export interface PrivacyDeclaration {
	id: string;
	appId: string;
	templateId: string;
	dataCollections: DataCollectionItem[] | null;
	gpDeletionMechanism: boolean;
	gpEncryptedInTransit: boolean;
	privacyPolicyUrl: string | null;
	trackingEnabled: boolean;
	trackingDomains: string[] | null;
	createdAt: string;
	updatedAt: string;
}

export interface PrivacyDeclarationInput {
	templateId: string;
	dataCollections?: DataCollectionItem[];
	gpDeletionMechanism?: boolean;
	gpEncryptedInTransit?: boolean;
	privacyPolicyUrl?: string | null;
	trackingEnabled?: boolean;
	trackingDomains?: string[] | null;
}

export interface PrivacyTemplate {
	id: string;
	name: string;
	description: string;
	platform: "ios" | "android";
	dataCollections: DataCollectionItem[];
}

// Age Rating
export interface AgeRating {
	id: string;
	appId: string;
	presetId: string;
	appleQuestionnaire: Record<string, string> | null;
	googleQuestionnaire: Record<string, string | boolean> | null;
	appleRating: string | null;
	googleRating: string | null;
	createdAt: string;
	updatedAt: string;
}

export interface AgeRatingInput {
	presetId: string;
	appleQuestionnaire?: Record<string, string>;
	googleQuestionnaire?: Record<string, string | boolean>;
}

export interface AgeRatingPreset {
	id: string;
	name: string;
	description: string;
	appleRating: string;
	googleRating: string;
	appleQuestionnaire: Record<string, string>;
	googleQuestionnaire: Record<string, string | boolean>;
}

export interface GlobalPromptEntry {
	customPrompt: string | null;
	defaultPrompt: string;
	isDefault: boolean;
}

export interface AppAiPrompt {
	id: string;
	appId: string;
	field: string;
	mode: string;
	prompt: string;
	createdAt: string;
	updatedAt: string;
}

// Categories
export interface AppStoreCategory {
	id: string;
	name: string;
}

export interface CategoriesData {
	primaryCategory: string | null;
	secondaryCategory: string | null;
	availableCategories: AppStoreCategory[];
}

export interface UpdateCategoriesInput {
	primaryCategory: string;
	secondaryCategory?: string;
}

export interface SuggestCategoryRequest {
	appId: string;
	appName: string;
	platform: string;
	description?: string;
}

export interface SuggestCategoryResponse {
	primary: string;
	secondary: string | null;
	reasoning: string;
	model: string;
}

// App Groups
export interface AppGroupMember {
	id: string;
	appId: string;
	sortOrder: number;
	app: {
		id: string;
		name: string;
		platform: Platform;
		iconUrl: string | null;
		bundleId: string;
	};
}

export interface AppGroup {
	id: string;
	name: string;
	iconUrl: string | null;
	sortOrder: number;
	useSharedProfile: boolean;
	workspaceId: string;
	createdAt: string;
	updatedAt: string;
	members: AppGroupMember[];
}

export interface GroupAsoProfile {
	id: string;
	groupId: string;
	createdAt: string;
	updatedAt: string;
	category: string | null;
	differentiator: string | null;
	keyFeatures: string[] | null;
	mainBenefit: string | null;
	oneLiner: string | null;
	problem: string | null;
	painPoints: string[] | null;
	targetAudience: string | null;
	userLanguage: string | null;
	competitiveAdvantage: string | null;
	competitors: string[] | null;
	positioning: string | null;
	brandVoiceExample: string | null;
	tone: string | null;
	wordsToAvoid: string[] | null;
	wordsToInclude: string[] | null;
	awards: string[] | null;
	downloadCount: string | null;
	pressQuotes: string[] | null;
	testimonials: string[] | null;
	freeFeatures: string[] | null;
	premiumFeatures: string[] | null;
	price: string | null;
	pricingModel: string | null;
	excludeKeywords: string[] | null;
	longTailKeywords: string[] | null;
	mustIncludeKeywords: string[] | null;
}

export type GroupAsoProfileInput = Omit<
	GroupAsoProfile,
	"id" | "groupId" | "createdAt" | "updatedAt"
>;

export interface SplitPreviewResult {
	availableSizes: { height: number; width: number }[];
	originalWidth: number;
	originalHeight: number;
	parts: number;
	partWidth: number;
	partHeight: number;
	targetWidth: number;
	targetHeight: number;
	suggestedParts: number;
	/** The accepted size whose shape fits the picture. */
	suggestedSize?: { height: number; width: number };
	previewUrl: string;
}

export interface SplitUploadResult {
	screenshots: VersionScreenshot[];
	count: number;
}

export interface PlatformCapabilities {
	listings: {
		fields: string[];
		maxLengths: Record<string, number>;
	};
	publishing: {
		hasVersions: boolean;
		hasTracks: boolean;
		hasReviewSubmission: boolean;
	};
	ageRating: { supported: boolean };
	categories: { supported: boolean };
	privacy: { supported: boolean };
	reviews: { supported: boolean; canReply: boolean };
	assets: {
		types: string[];
		screenshotDevices: string[];
	};
}

// Group Localizations & Review Info
export interface GroupLocalization {
	id: string;
	groupId: string;
	language: string;
	name: string | null;
	description: string | null;
}

export interface ReviewInfo {
	id: string;
	reviewNotes: string | null;
	screenshotUrl: string | null;
	useGroupDefault?: boolean;
}

// In-App Purchases & Subscriptions
export interface PurchaseLocalization {
	id: string;
	purchaseId: string;
	language: string;
	name: string | null;
	description: string | null;
	externalId: string | null;
	syncedAt: string | null;
}

export interface PurchasePrice {
	id: string;
	purchaseId: string;
	territory: string;
	currency: string;
	price: string;
	externalId: string | null;
	syncedAt: string | null;
}

export interface InAppPurchase {
	id: string;
	appId: string;
	externalId: string;
	productId: string;
	name: string;
	productType: string;
	status: string;
	duration: string | null;
	groupId: string | null;
	familySharable: boolean;
	availableTerritories: string[] | null;
	reviewInfo: ReviewInfo | null;
	syncedAt: string | null;
	localizations: PurchaseLocalization[];
	prices: PurchasePrice[];
}

export interface SubscriptionGroup {
	id: string;
	appId: string;
	externalId: string;
	name: string;
	localizations: GroupLocalization[];
	availableTerritories: string[] | null;
	reviewInfo: ReviewInfo | null;
	syncedAt: string | null;
	subscriptions: InAppPurchase[];
}

export interface PurchaseSyncResult {
	syncedGroups: number;
	syncedSubscriptions: number;
	syncedIaps: number;
}

export interface CreatePurchaseInput {
	name: string;
	productId: string;
	productType: string;
	localizations?: { language: string; name?: string; description?: string }[];
	prices?: { territory: string; currency: string; price: string }[];
}

export interface UpdatePurchaseInput {
	name?: string;
	localizations?: { language: string; name?: string; description?: string }[];
	prices?: { territory: string; currency: string; price: string }[];
}

export interface CreateGroupInput {
	name: string;
}

export interface CreateSubscriptionInput {
	name: string;
	productId: string;
	duration: string;
	localizations?: { language: string; name?: string; description?: string }[];
	prices?: { territory: string; currency: string; price: string }[];
}

export interface AiChatMessage {
	appId: string;
	chatType: string;
	content: string;
	createdAt: string;
	id: string;
	role: "assistant" | "user";
	sortOrder: number;
	updatedAt: string;
	workspaceId: string;
}

// AI Quick Action
export interface MonetizationPlan {
	deletes?: string[];
	groupDeletes?: string[];
	edits?: Array<{
		localizations?: Array<{
			description?: string;
			language: string;
			name?: string;
		}>;
		name?: string;
		prices?: Array<{ currency: string; price: string; territory: string }>;
		purchaseId: string;
	}>;
	groupEdits?: Array<{
		availability?: string[];
		groupId: string;
		localizations?: Array<{
			description?: string;
			language: string;
			name?: string;
		}>;
		name?: string;
		reviewNotes?: string;
	}>;
	groups?: Array<{
		availability?: string[];
		id?: string;
		localizations?: Array<{
			description?: string;
			language: string;
			name?: string;
		}>;
		name: string;
		reviewNotes?: string;
		subscriptions: Array<{
			duration: string;
			localizations?: Array<{
				description?: string;
				language: string;
				name?: string;
			}>;
			name: string;
			prices?: Array<{ currency: string; price: string; territory: string }>;
			productId: string;
		}>;
	}>;
	purchases?: Array<{
		localizations?: Array<{
			description?: string;
			language: string;
			name?: string;
		}>;
		name: string;
		prices?: Array<{ currency: string; price: string; territory: string }>;
		productId: string;
		productType: string;
	}>;
}

export interface QuickActionFocusContext {
	duration?: string;
	groupName?: string;
	id: string;
	localizations?: Array<{
		description?: string;
		language: string;
		name?: string;
	}>;
	name: string;
	prices?: Array<{ currency: string; price: string; territory: string }>;
	productId?: string;
	productType?: string;
	type: "group" | "purchase";
}

export const APP_STORE_LANGUAGES = [
	{ label: "Arabic", locale: "ar-SA" },
	{ label: "Catalan", locale: "ca" },
	{ label: "Chinese (Simplified)", locale: "zh-Hans" },
	{ label: "Chinese (Traditional)", locale: "zh-Hant" },
	{ label: "Croatian", locale: "hr" },
	{ label: "Czech", locale: "cs" },
	{ label: "Danish", locale: "da" },
	{ label: "Dutch", locale: "nl-NL" },
	{ label: "English (Australia)", locale: "en-AU" },
	{ label: "English (Canada)", locale: "en-CA" },
	{ label: "English (U.K.)", locale: "en-GB" },
	{ label: "English (U.S.)", locale: "en-US" },
	{ label: "Finnish", locale: "fi" },
	{ label: "French", locale: "fr-FR" },
	{ label: "French (Canada)", locale: "fr-CA" },
	{ label: "German", locale: "de-DE" },
	{ label: "Greek", locale: "el" },
	{ label: "Hebrew", locale: "he" },
	{ label: "Hindi", locale: "hi" },
	{ label: "Hungarian", locale: "hu" },
	{ label: "Indonesian", locale: "id" },
	{ label: "Italian", locale: "it" },
	{ label: "Japanese", locale: "ja" },
	{ label: "Korean", locale: "ko" },
	{ label: "Malay", locale: "ms" },
	{ label: "Norwegian", locale: "no" },
	{ label: "Polish", locale: "pl" },
	{ label: "Portuguese (Brazil)", locale: "pt-BR" },
	{ label: "Portuguese (Portugal)", locale: "pt-PT" },
	{ label: "Romanian", locale: "ro" },
	{ label: "Russian", locale: "ru" },
	{ label: "Slovak", locale: "sk" },
	{ label: "Spanish (Mexico)", locale: "es-MX" },
	{ label: "Spanish (Spain)", locale: "es-ES" },
	{ label: "Swedish", locale: "sv" },
	{ label: "Thai", locale: "th" },
	{ label: "Turkish", locale: "tr" },
	{ label: "Ukrainian", locale: "uk" },
	{ label: "Vietnamese", locale: "vi" },
] as const;

// ============ Research (ASO Review Analyzer) ============

export type ResearchStoreKind = "appstore" | "playstore";

export type ResearchSearchScope = "appstore" | "both" | "playstore";

export interface ResearchSuggestion {
	developer: string;
	icon?: string;
	id: string;
	rating?: number;
	store: ResearchStoreKind;
	title: string;
	url: string;
}

export interface ResearchAppMeta {
	adSupported?: boolean;
	contentRating?: string;
	country: string;
	description?: string;
	developer: string;
	downloads?: string;
	free?: boolean;
	genre?: string;
	iapRange?: string;
	icon?: string;
	id: string;
	lastUpdate?: string;
	minInstalls?: number;
	offersIAP?: boolean;
	price?: string;
	rating?: number;
	ratingsCount?: number;
	released?: string;
	reviewsCount?: number;
	screenshots?: string[];
	store: ResearchStoreKind;
	summary?: string;
	title: string;
	url: string;
	version?: string;
}

export interface ResearchReview {
	date?: string;
	stars: number;
	store: ResearchStoreKind;
	text: string;
	title?: string;
	version?: string;
}

export interface ResearchHeuristicBucket {
	count: number;
	id: string;
	label: string;
	quotes: string[];
}

export interface ResearchHeuristics {
	buckets: ResearchHeuristicBucket[];
	byStars: Record<string, number>;
	negative: number;
	negativeShare: number;
	total: number;
}

export interface ResearchScrapeResult {
	heuristics: ResearchHeuristics;
	meta: ResearchAppMeta;
	reviews: ResearchReview[];
}

export type ResearchSeverity = "high" | "low" | "medium";

export interface ResearchAnalysisCategory {
	count: number;
	id: string;
	insight: string;
	quotes: string[];
	severity: ResearchSeverity;
}

export interface ResearchAnalysisFeature {
	insight: string;
	mentions: number;
	name: string;
}

export interface ResearchAsoKeyword {
	keyword: string;
	reason: string;
}

export interface ResearchAnalysis {
	asoKeywords: ResearchAsoKeyword[];
	categories: ResearchAnalysisCategory[];
	featuresHated: ResearchAnalysisFeature[];
	featuresLoved: ResearchAnalysisFeature[];
	metadataTips: string[];
	quickWins: string[];
	sentiment: { negative: number; neutral: number; positive: number };
	summary: string;
	topIrritations: string[];
}

export interface ResearchKeywordPosition {
	appstore?: number | null;
	keyword: string;
	playstore?: number | null;
}

export interface ResearchMarketSnapshot {
	country: string;
	devReplyRate?: number;
	error?: string;
	negativeShare?: number;
	rating?: number;
	ratingsCount?: number;
}

export interface ResearchVisualAnalysis {
	conversionTips: string[];
	iconVerdict: string;
	screenshotFindings: string[];
}

export interface ResearchComparison {
	featureGaps: string[];
	theyDoBetter: string[];
	verdict: string;
	weDoBetter: string[];
}

export interface ResearchCompareResult {
	comparison?: ResearchComparison;
	compHeuristics: ResearchHeuristics;
	compMeta: ResearchAppMeta;
	compReviews: ResearchReview[];
	model?: string;
}

// ============ Research history & Rank tracking ============

export type ResearchRunKind = "manual" | "scheduled";

export type AutoResearchFrequency = "daily" | "monthly" | "weekly";

export const MAX_TRACKED_KEYWORDS_PER_LANGUAGE = 80;

export interface ResearchRunReport {
	analysis?: ResearchAnalysis;
	deep?: boolean;
	heuristics: ResearchHeuristics;
	keywords?: ResearchKeywordPosition[];
	meta: ResearchAppMeta;
	reviewsCount: number;
}

// Row shape returned by list endpoints (no `report` payload).
export interface ResearchRunSummary {
	appId: string | null;
	country: string | null;
	createdAt: string;
	externalId: string | null;
	id: string;
	kind: ResearchRunKind;
	store: ResearchStoreKind | null;
	summary: string | null;
	title: string | null;
}

export interface ResearchRun extends ResearchRunSummary {
	report: ResearchRunReport;
}

export interface AppTrackingConfig {
	appId: string;
	autoResearchEnabled: boolean;
	autoResearchFrequency: AutoResearchFrequency;
	emailRankDigest: boolean;
	lastAutoResearchAt: string | null;
	lastRankCheckAt: string | null;
	notifyEmail: string | null;
	rankTrackingEnabled: boolean;
	workspaceId: string;
}

export interface TrackedKeyword {
	appId: string;
	country: string;
	createdAt: string;
	id: string;
	keyword: string;
	/** One of the team's own target keywords. Absent on servers older than 0.21.0. */
	starred?: boolean;
}

export interface LatestRankPosition {
	capturedAt: string;
	country: string;
	delta: number | null;
	keyword: string;
	platform: ResearchStoreKind;
	position: number | null;
	previousPosition: number | null;
}

export interface RankSnapshot {
	country: string;
	createdAt: string;
	id: string;
	keyword: string;
	platform: ResearchStoreKind;
	position: number | null;
	/** Store version live when measured; null = unknown (server 0.28.0+). */
	version?: string | null;
}

export interface RankAnnotation {
	date: string | null;
	field: string;
	language: string;
	newValue: string | null;
	oldValue: string | null;
	/** Human-readable marker text, e.g. "Version 1.5 created". */
	label?: string;
	/** "listing_field" | "version_created" | "version_submitted" | ... */
	type?: string;
}

export interface RankHistory {
	annotations: RankAnnotation[];
	snapshots: RankSnapshot[];
}

export interface TrackingSchedule {
	timezone: string;
	rankCheckHours: number[];
	scoreRefreshHour: number;
	autoResearchHour: number;
	/** Null when auto-research is off. */
	nextAutoResearchAt: string | null;
}

/** Workspace-wide morning email; replaces the per-app digests while on. */
export interface DailySummarySettings {
	/** Address set on the setting; null = fallback. */
	email: string | null;
	/** Where the next summary goes (setting, else a per-app report email, else the owner). */
	effectiveEmail: string | null;
	enabled: boolean;
	lastSentAt: string | null;
	schedule: { hour: number; minute: number; timezone: string };
	/** Apps with rank tracking or auto-research on: what the email covers. */
	trackedApps: number;
}

export interface DailySummarySendResult {
	apps: number;
	sent: boolean;
	to: string | null;
}

export interface TrackingOverview {
	config: AppTrackingConfig;
	keywords: TrackedKeyword[];
	positions: LatestRankPosition[];
	/** Absent on servers older than 0.20.0. */
	schedule?: TrackingSchedule;
}

/** A keyword idea for one market, with its newest stored score if any. */
export interface KeywordSuggestion {
	keyword: string;
	popularity: number | null;
	difficulty: number | null;
	opportunity: number | null;
	classification: KeywordClassification | null;
	appRank: number | null;
	/** Day of the newest score, null when never scored. */
	scoredAt: string | null;
	winnable: boolean | null;
}

export interface MarketSuggestions {
	country: string;
	cap: number;
	trackedCount: number;
	sourceKeywords: number;
	suggestions: KeywordSuggestion[];
}

export interface TrackingSummaryStats {
	avgPosition: number | null;
	bestPosition: number | null;
	declinedCount: number;
	improvedCount: number;
	lastCheckedAt: string | null;
	rankedKeywords: number;
	top10Count: number;
	trackedKeywords: number;
}

export interface TrackingSummary {
	config: AppTrackingConfig;
	positions: LatestRankPosition[];
	/** Latest rank check; the first one runs in the background. */
	rankCheck?: RankCheckRun | null;
	stats: TrackingSummaryStats;
}

// ============ Rank check jobs + per-market overview ============

export type RankCheckStatus = "completed" | "failed" | "interrupted" | "running";

export interface RankLookupFailure {
	attempts: number;
	country: string;
	error: string;
	keyword: string;
	status: number | null;
}

export interface RankCheckRun {
	appId: string;
	checked: number;
	error: string | null;
	failed: number;
	failures: RankLookupFailure[];
	finishedAt: string | null;
	id: string;
	kind: string;
	measured: number;
	/** 0..1 */
	progress: number;
	ranked: number;
	startedAt: string;
	status: RankCheckStatus;
	total: number;
}

export interface RankCheckStart {
	alreadyRunning: boolean;
	run: RankCheckRun;
}

export interface RankTrackingSupport {
	devices: AppDevice[];
	note: string | null;
	store: ResearchStoreKind;
	supported: boolean;
	surface: "iphone-search" | "play-search" | null;
}

/** The best-placed tracked keyword that is not the app's own name. */
export interface TrackingMarketBestKeyword {
	/** Positive = moved up since the previous measurement. */
	delta: number | null;
	keyword: string;
	position: number;
}

export interface TrackingMarketStats {
	avgPosition: number | null;
	/** Absent on servers older than 0.20.1. */
	bestEarned?: TrackingMarketBestKeyword | null;
	bestPosition: number | null;
	declined: number;
	dropped: number;
	/**
	 * Ranked / top 10 / top 50 over keywords that are not the app's own name
	 * ("#1 for buzzin" proves nothing). Absent on servers older than 0.20.1.
	 */
	earnedRanked?: number;
	earnedTop10?: number;
	earnedTop50?: number;
	/** Median over the same keywords. Absent on servers older than 0.21.2. */
	earnedMedianPosition?: number | null;
	entered: number;
	failedLastRun: number;
	improved: number;
	lastCheckedAt: string | null;
	measured: number;
	medianPosition: number | null;
	ranked: number;
	/** Starred (own target) keywords. Absent on servers older than 0.21.0. */
	starred?: number;
	/** Starred keywords in the top 10 now. Absent on servers older than 0.21.0. */
	starredTop10?: number;
	top10: number;
	top50: number;
	tracked: number;
}

export interface TrackingMarket extends TrackingMarketStats {
	country: string;
}

export interface TrackingMarketsOverview {
	app: {
		devices: AppDevice[];
		externalId: string;
		id: string;
		name: string;
		platform: string;
	};
	lastRun: RankCheckRun | null;
	markets: TrackingMarket[];
	rankTracking: RankTrackingSupport;
	totals: TrackingMarketStats & { markets: number };
}

/**
 * One market on one local day (scheduler time zone), counted like the market
 * table: every tracked keyword at its last measurement on or before the day.
 * `ranked`, `top10`, `top50` and `median` leave out the app's own name.
 */
export interface TrackingMarketHistoryPoint {
	/** "2026-11-04" */
	day: string;
	/** Keywords measured on this very day. */
	measured: number;
	median: number | null;
	ranked: number;
	top10: number;
	top50: number;
	tracked: number;
}

export interface TrackingMarketHistory {
	country: string;
	/** Oldest first; days without a measurement are left out. */
	points: TrackingMarketHistoryPoint[];
}

/** `GET /apps/:id/tracking/markets/history` (backend 0.27.0+). */
export interface TrackingMarketsHistory {
	from: string;
	markets: TrackingMarketHistory[];
	timeZone: string;
	to: string;
}

export interface BulkAddMarketResult {
	added: string[];
	country: string;
	rejected: string[];
	skipped: string[];
}

export interface BulkStarMarketResult {
	country: string;
	notTracked: string[];
	updated: string[];
}

export interface BulkStarKeywordsResult {
	results: BulkStarMarketResult[];
	totals: { notTracked: number; updated: number };
}

export interface BulkAddKeywordsResult {
	keywords: TrackedKeyword[];
	results: BulkAddMarketResult[];
	totals: { added: number; rejected: number; skipped: number };
}

// ============ Tracker board ============

export type MetadataField = "title" | "subtitle" | "keywords";

export interface BoardLeader {
	title: string;
	developer: string;
	ratingsCount: number | null;
	rating: number | null;
}

export interface BoardRankPoint {
	day: string;
	/** NULL means measured but outside the scanned depth, not position zero. */
	position: number | null;
}

export interface BoardScorePoint {
	day: string;
	difficulty: number;
	popularity: number | null;
}

export interface BoardKeyword {
	keyword: string;
	country: string;
	platform: ResearchStoreKind;
	/**
	 * Tracked keyword id (null for history of a phrase no longer tracked) and
	 * whether it is one of the team's own targets. Absent on servers older
	 * than 0.21.0.
	 */
	keywordId?: string | null;
	starred?: boolean;
	position: number | null;
	previousPosition: number | null;
	/** Positive = moved up. */
	delta: number | null;
	bestPosition: number | null;
	measuredAt: string | null;
	difficulty: number | null;
	difficultyLabel: string | null;
	/** Negative = the term got easier. */
	difficultyDelta: number | null;
	popularity: number | null;
	opportunity: number | null;
	classification: KeywordClassification | null;
	scoredAt: string | null;
	rankTrend: BoardRankPoint[];
	scoreTrend: BoardScorePoint[];
	leader: BoardLeader | null;
	metadataFields: MetadataField[];
	pick: boolean;
}

export type BoardMoveKind = "entered" | "dropped" | "moved" | "new";

export interface BoardMove {
	keyword: string;
	country: string;
	kind: BoardMoveKind;
	from: number | null;
	to: number | null;
	difficultyDelta: number | null;
}

export interface BoardRun {
	day: string;
	measured: number;
	ranked: number;
	top10: number;
	avgDifficulty: number | null;
}

export interface BoardChange {
	date: string;
	field: string;
	language: string;
	label: string;
	newValue: string | null;
	oldValue: string | null;
	type: string;
}

export interface BoardGap {
	keyword: string;
	fields: MetadataField[];
	difficulty: number | null;
	popularity: number | null;
}

export interface BoardStats {
	tracked: number;
	/** Absent on servers older than 0.21.0. */
	starred?: number;
	ranked: number;
	top10: number;
	picks: number;
	avgPosition: number | null;
	bestPosition: number | null;
	improved: number;
	declined: number;
	lastCheckedAt: string | null;
	lastScoredAt: string | null;
	runs: number;
}

export interface TrackingBoard {
	country: string;
	countries: string[];
	language: string;
	stats: BoardStats;
	keywords: BoardKeyword[];
	movement: BoardMove[];
	runs: BoardRun[];
	changes: BoardChange[];
	metadataGap: BoardGap[];
	/** Metadata terms with no tracking at all - candidates, not gaps. */
	metadataUntracked: string[];
}

// ============ Downloads per keyword (server 0.30.0+) ============

/** google_play_report = real Play numbers; app_store_estimate = model, not Apple data. */
export type KeywordDownloadsSource =
	| "google_play_report"
	| "app_store_estimate"
	| "unsupported";

export interface DownloadRange {
	high: number;
	low: number;
}

export interface PlaySearchFunnel {
	acquisitions: number;
	visitors: number;
}

export interface PlayKeywordDownloads {
	/** null = not in Play's report for the month. */
	currentMonth: PlaySearchFunnel | null;
	latestMonth: PlaySearchFunnel | null;
	terms: string[];
}

export interface EstimatedKeywordDownloads {
	/** Below position 20 the model expects no search downloads. */
	beyondModel: boolean;
	perDay: DownloadRange;
	perMonth: DownloadRange;
	popularity: number | null;
	position: number;
	scoredAt: string;
}

export interface KeywordDownloadsRow {
	estimate: EstimatedKeywordDownloads | null;
	keyword: string;
	play: PlayKeywordDownloads | null;
}

export interface PlayMonthTotals {
	available: boolean;
	lastDay: string | null;
	/** YYYY-MM */
	month: string;
	searchInstalls: number | null;
	searchVisitors: number | null;
}

export interface PlayDownloadsSummary {
	currentMonth: PlayMonthTotals | null;
	fetchedAt: string | null;
	latestMonth: PlayMonthTotals | null;
	message: string | null;
	scope: "all_countries";
	status: StorePerformanceStatus;
	tvOnly: boolean;
}

export interface EstimatedDownloadsSummary {
	daysPerMonth: number;
	perDay: DownloadRange;
	perMonth: DownloadRange;
	ranked: number;
	scored: number;
}

export interface KeywordDownloadsReport {
	country: string;
	estimate: EstimatedDownloadsSummary | null;
	keywords: KeywordDownloadsRow[];
	message: string | null;
	platform: string;
	play: PlayDownloadsSummary | null;
	source: KeywordDownloadsSource;
}

// ============ Positions per store version ============

/** Listing text a store indexes for search; null = not known. */
export interface ListingText {
	keywords: string | null;
	subtitle: string | null;
	title: string | null;
}

export type ListingTextField = keyof ListingText;

/** Version key of measurements whose store version is not known. */
export const UNKNOWN_VERSION_KEY = "unknown";

export interface ByVersionListing extends ListingText {
	firstSeenAt: string;
	id: string;
	inferred: boolean;
	language: string | null;
	lastSeenAt: string;
}

export interface ByVersionColumn {
	/** Text fields that differ from the previous (older) version. */
	changedFields: ListingTextField[];
	/** Every measurement was matched to the version afterwards (estimated). */
	inferred: boolean;
	/** Version string, or UNKNOWN_VERSION_KEY. */
	key: string;
	listing: ListingText | null;
	listings: ByVersionListing[];
	measuredFrom: string;
	measuredTo: string;
	measurements: number;
	releasedAt: string | null;
	versionString: string | null;
}

export interface ByVersionCell {
	best: number | null;
	/** Positions gained vs the previous version (positive = up). */
	delta: number | null;
	/** Last position while the version was live; null = not in the top 50. */
	last: number | null;
	measurements: number;
	ranked: number;
}

export interface ByVersionKeyword {
	/** Keyed by ByVersionColumn.key; missing = not measured under it. */
	cells: Record<string, ByVersionCell>;
	keyword: string;
	starred: boolean;
	tracked: boolean;
}

export interface RankByVersion {
	country: string;
	keywords: ByVersionKeyword[];
	/** Newest version first. */
	versions: ByVersionColumn[];
}

// ============ Audit history ============

export interface AuditHistoryPoint {
	country: string;
	date: string;
	storeScore: number;
	draftScore: number | null;
	issues: number | null;
}

export interface AuditHistoryChange {
	date: string;
	field: string;
	language: string;
	newValue: string | null;
	oldValue: string | null;
}

export interface AuditHistory {
	points: AuditHistoryPoint[];
	changes: AuditHistoryChange[];
	/** The measurement `changes` is counted from; NULL on a first audit. */
	since: string | null;
}

// ============ Keyword scoring (research) ============

export type KeywordClassification =
	| "sweet-spot"
	| "good-target"
	| "hidden-gem"
	| "moderate"
	| "high-competition"
	| "low-volume"
	| "avoid"
	| "unknown";

export interface KeywordCompetitor {
	trackId: string;
	title: string;
	developer: string;
	rating?: number;
	ratingsCount?: number;
	released?: string;
	genre?: string;
	icon?: string;
	url?: string;
	price?: string;
}

export interface KeywordDifficultyBreakdown {
	rawTotal: number;
	overrideReason: "smallResultSet" | "weakLeader" | "backfill" | null;
	isBrandKeyword: boolean;
	brandName: string | null;
	ratingVolume: number;
	reviewVelocity: number;
	dominantPlayers: number;
	ratingQuality: number;
	marketAge: number;
	publisherDiversity: number;
	titleRelevance: number;
	titleMatchCount: number;
	medianReviews: number;
	avgReviews: number;
}

export interface KeywordRankingTier {
	tierScore: number;
	label: string;
	minReviews: number;
	weakestApp: string | null;
	medianReviews: number;
	weakCount: number;
	freshCount: number;
	titleKeywordCount: number;
	totalApps: number;
}

export interface KeywordRankingTiers {
	top5: KeywordRankingTier;
	top10: KeywordRankingTier;
	top20: KeywordRankingTier;
}

export interface KeywordDownloadEstimates {
	dailySearches: number;
	positions: Array<{
		position: number;
		ttr: number;
		low: number;
		high: number;
	}>;
	tiers: {
		top5: { low: number; high: number };
		top6to10: { low: number; high: number };
		top11to20: { low: number; high: number };
	};
}

export interface KeywordScore {
	keyword: string;
	country: string;
	/** Effective popularity: internal estimate, or Apple's official value. */
	popularity: number | null;
	internalPopularity?: number | null;
	applePopularity?: number | null;
	popularitySource?: "internal" | "apple";
	popularityFallback?: boolean;
	appleGenre?: string | null;
	difficulty: number;
	difficultyLabel: string;
	opportunity: number;
	classification: KeywordClassification;
	breakdown: KeywordDifficultyBreakdown;
	tiers: KeywordRankingTiers;
	downloads: KeywordDownloadEstimates;
	appRank?: number | null;
	competitors: KeywordCompetitor[];
	/** When the App Store search behind the score was made (ISO, server 0.25.0+). */
	scoredAt?: string;
	/** True when the score came from the 7-day cross-workspace cache. */
	cached?: boolean;
	error?: string;
}


// ============ Keyword score history (server-side snapshots) ============

export interface KeywordHistoryRow {
	id: string;
	keyword: string;
	country: string;
	day: string;
	popularity: number | null;
	difficulty: number;
	opportunity: number;
	classification: string;
	appRank: number | null;
}

export interface KeywordTrendPoint {
	day: string;
	popularity: number | null;
	difficulty: number;
	opportunity: number;
	classification: string;
	appRank: number | null;
}

export interface KeywordCountrySummary {
	country: string;
	keywords: number;
	ranked: number;
	estimatedDailyDownloads: { low: number; high: number };
	classifications: Record<string, number>;
	topOpportunities: Array<{
		keyword: string;
		opportunity: number;
		classification: string;
		popularity: number | null;
	}>;
}

// ============ Apple Ads (official search popularity) ============

export interface AppleAdsStatus {
	connected: boolean;
	orgId: string | null;
	source: "internal" | "apple";
	latestAvailableWeek: string;
	activeWeeks: Array<{ country: string; week: string; termCount: number }>;
}

export interface AppleTrendPoint {
	week: string;
	popularity: number;
	genre: string;
	rankInGenre: number;
}

export interface AppleMover {
	term: string;
	genre: string;
	previous: number;
	current: number;
	delta: number;
}

export interface AppleImpressionRow {
	id: string;
	country: string;
	searchTerm: string;
	week: string;
	lowShare: number;
	highShare: number;
	rank: number | null;
	popularityTier: number | null;
}

// ── App audit ───────────────────────────────────────────────────────

export interface AuditIssue {
  id: string;
  severity: "high" | "medium" | "low";
  title: string;
  detail: string;
  scorePenalty: number;
  appboard?: string;
  /** False when the issue is context we cannot act on inside the panel. */
  actionable: boolean;
}

export interface AuditResult {
  asoScore: number;
  issues: AuditIssue[];
  strengths: string[];
  themes: string[];
}

export interface AppAuditReport {
  appId: string;
  country: string;
  language: string;
  measuredAt: string;
  store: AuditResult;
  draft: (AuditResult & { changedFields: string[] }) | null;
  keywords: KeywordScore[];
  /** Keywords from this app's own category - the ones worth acting on. */
  recommendable: string[];
  /** False on Google Play: no difficulty data, so text and screenshot rules only. */
  keywordsSupported: boolean;
  /** The model's reading of the audit, when the workspace has a working key. */
  ai?: AuditAiInsights | null;
}

export interface AuditAiPriority {
  title: string;
  why: string;
  how: string;
}

export interface AuditAiRewrites {
  title: string | null;
  subtitle: string | null;
  keywords: string | null;
  opening: string | null;
}

export interface AuditAiInsights {
  generatedAt: string;
  language: string;
  model: string;
  summary: string;
  priorities: AuditAiPriority[];
  rewrites: AuditAiRewrites;
}

/** One entry of OpenRouter's model catalog as the backend serves it. */
export interface AiModel {
  id: string;
  name: string;
  provider: string;
  contextLength: number | null;
  /** USD per token. */
  pricing: { prompt: number; completion: number };
}

export interface AppAuditResponse {
  status: "measuring" | "ready" | "failed" | "not-in-store";
  refreshing: boolean;
  report: AppAuditReport | null;
  error?: string;
}

// ── Audit suggestions (accept-or-reject text proposals) ─────────────

export interface Suggestion {
  id: string;
  field: "title" | "shortDesc" | "keywords";
  language: string;
  current: string;
  proposed: string;
  reason: string;
  points: number;
  keyword?: string;
}

export interface SuggestionsResponse {
  language: string | null;
  source: "draft" | "remote" | null;
  status: "ready" | "no-audit";
  suggestions: Suggestion[];
}

// ── Bulk copy (apply one app's setup to many) ─────────────────────────

export type BulkCopyPart =
  | "about"
  | "privacy"
  | "ageRating"
  | "keywords"
  | "prompts"
  | "listings";

export interface BulkCopyRequest {
  sourceAppId: string;
  targetAppIds: string[];
  parts: BulkCopyPart[];
}

export interface BulkCopyChange {
  appId: string;
  appName: string;
  part: BulkCopyPart;
  /** Field or item the change touches, e.g. "title" or "habit tracker". */
  field: string;
  language?: string;
  before: string | null;
  after: string | null;
}

export interface BulkCopyPreview {
  changes: BulkCopyChange[];
  skipped: { appId: string; appName: string; part: BulkCopyPart; reason: string }[];
}

export interface BulkCopyResult {
  results: {
    appId: string;
    appName: string;
    part: BulkCopyPart;
    status: "ok" | "error" | "skipped";
    message?: string;
    changed: number;
  }[];
}

// ── Workspace overview (every app in one place) ───────────────────────

export interface OverviewAppRow {
  id: string;
  name: string;
  platform: Platform;
  iconUrl: string | null;
  /** "local" = created here and in no store yet. */
  connectionMode: "api" | "public" | "local";
  storeRating: number | null;
  storeRatingsCount: number | null;
  reviewsTotal: number;
  reviewsUnanswered: number;
  auditScore: number | null;
  draftScore: number | null;
  trackedKeywords: number;
  avgPosition: number | null;
  top10Count: number;
  lastSyncedAt: string | null;
}

export interface WorkspaceOverview {
  apps: OverviewAppRow[];
  totals: {
    apps: number;
    reviewsUnanswered: number;
    trackedKeywords: number;
    /** No store sales API is wired, so this is always false today. */
    downloadsAvailable: boolean;
  };
}

// ── AI availability ───────────────────────────────────────────────────

export interface AiStatus {
  configured: boolean;
  /** "workspace" = own key in Settings, "instance" = the self-hosted env key. */
  source: "workspace" | "instance" | null;
  /** Last OpenRouter failure for this workspace, e.g. a rejected key. */
  lastError: string | null;
}

// --- Store performance (Google Play bulk reports, server 0.22.0) ---

/** Store listing funnel: visitors of the listing and installs from it. */
export interface StoreFunnel {
	acquisitions: number;
	/** 0..1, null when nobody visited. */
	conversionRate: number | null;
	visitors: number;
}

export interface StoreTrafficSourceRow extends StoreFunnel {
	source: string;
}

export interface StoreSearchTermRow extends StoreFunnel {
	term: string;
}

/** Play placeholder in the search term column ("Other", "No search terms specified"). */
export interface StorePlaceholderRow extends StoreFunnel {
	label: string;
}

export interface StoreCampaignRow extends StoreFunnel {
	utmCampaign: string;
	utmSource: string;
}

export interface StoreCountryRow extends StoreFunnel {
	country: string;
}

export interface StoreTrafficReport {
	campaigns: StoreCampaignRow[];
	searchTermPlaceholders: StorePlaceholderRow[];
	searchTerms: StoreSearchTermRow[];
	sources: StoreTrafficSourceRow[];
	totals: StoreFunnel;
}

export interface StoreInstallsReport {
	activeDevices: number | null;
	deviceInstalls: number;
	deviceUninstalls: number;
	installEvents: number;
	lastDay: string | null;
	uninstallEvents: number;
	updateEvents: number;
	userInstalls: number;
	userUninstalls: number;
}

export interface StorePerformanceMonth {
	countries: StoreCountryRow[] | null;
	files: { country: boolean; installs: boolean; trafficSource: boolean };
	installs: StoreInstallsReport | null;
	lastDay: string | null;
	/** YYYY-MM */
	month: string;
	traffic: StoreTrafficReport | null;
}

export type StorePerformanceStatus =
	| "ok"
	| "bucket_missing"
	| "integration_required"
	| "access_denied"
	| "bucket_not_found"
	| "credentials_invalid"
	| "error";

export interface StorePerformanceReport {
	bucket: string | null;
	devices: string[];
	fetchedAt: string | null;
	message: string | null;
	months: StorePerformanceMonth[];
	packageName: string;
	serviceAccountEmail: string | null;
	status: StorePerformanceStatus;
	storeId: string;
	supported: true;
	tvOnly: boolean;
}

export interface StorePerformanceUnsupported {
	message: string;
	platform: string;
	supported: false;
}

export type StorePerformanceResponse =
	| StorePerformanceReport
	| StorePerformanceUnsupported;
