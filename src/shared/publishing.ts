export type PublishingPlatform='tiktok'|'facebook'|'threads'|'youtube'|'instagram';
export interface PublishingAccount {id:string;skillId:string;integrationId:string;platform:PublishingPlatform;name:string;enabled:boolean;organizationId:string;accountType:string}
export interface RemoteChannel {id:string;name:string;platform:PublishingPlatform;disabled:boolean;profile?:string;organizationId:string;organizationName:string;accountType:string;reason?:string}
export interface YoutubeSettings {title:string;privacy:'public'|'private'|'unlisted';madeForKids:boolean;categoryId:'22'|'24'|'26'|'27'|'28'}
export interface PublicationTarget {accountId:string;scheduledAt:string;caption:string;isAiGenerated:boolean;youtube?:YoutubeSettings}
export interface PublicationRequest {expectedRevision:number;targets:PublicationTarget[];confirmed:boolean}
export type PublicationState='preparing'|'sending'|'uncertain'|'scheduled'|'failed'|'published';
export interface PublicationAttempt {id:string;revision:number;accountId:string|null;accountName:string;platform:string;status:PublicationState;scheduledAt:string|null;checkedAt:string|null;caption:string;postId:string|null;url:string|null;error:string|null;canRetry:boolean;created:string}
export interface PublicationView {enabled:boolean;profileId:string|null;accounts:PublishingAccount[];attempts:PublicationAttempt[]}
