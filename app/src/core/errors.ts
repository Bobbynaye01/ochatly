import { Alert, Platform } from 'react-native';
import { ApiError, ApiMissing } from '@/data/api/api';
import { t, type TKey } from './i18n';

// Codes stables renvoyés par le serveur → message pour l'utilisateur.
const CODES: Record<string, TKey> = {
  NETWORK_ERROR: 'errNetwork',
  TOO_MANY_REQUESTS: 'errTooMany',
  EMAIL_DOMAIN_NOT_ALLOWED: 'errEmailDomain',
  EMAIL_ALREADY_REGISTERED: 'errAccountExists',
  ALREADY_VERIFIED: 'errAccountExists',
  PHONE_NOT_SUPPORTED: 'errPhoneMissing',
  INVALID_CODE: 'wrongCode',
  CODE_EXPIRED: 'errCodeExpired',
  NOT_A_PROMOTION: 'errNotAPromotion',
  ALREADY_IN_A_PROMOTION: 'errAlreadyInPromotion',
  FRIENDS_ONLY: 'errFriendsOnly',
  USER_NOT_ACCEPTING_MESSAGES: 'errNotAccepting',
  BLOCKED: 'errBlocked',
  GROUP_MEMBERS_MUST_BE_FRIENDS: 'errGroupFriends',
  ALREADY_FRIENDS: 'errAlreadyFriends',
  REQUEST_ALREADY_SENT: 'errRequestSent',
  ANNOUNCEMENTS_ONLY: 'errAnnouncementsOnly',
  NOT_ALLOWED: 'errNotAllowed',
  MODERATORS_ONLY: 'errNotAllowed',
  TEXT_ONLY: 'errTextOnly',
  INVALID_CREDENTIALS: 'errInvalidCredentials',
  EMAIL_NOT_VERIFIED: 'errEmailNotVerified',
  USERNAME_TAKEN: 'errUsernameTaken',
  DEMO_ACCOUNT_LOCKED: 'errDemoLocked',
  DEMO_DISABLED: 'errDemoDisabled',
  UNSUPPORTED_MEDIA: 'errMediaUnsupported',
  FILE_TOO_LARGE: 'errFileTooLarge',
  POST_EMPTY: 'errPostEmpty',
  POST_NOT_FOUND: 'errNotFound',
  OPPORTUNITY_NOT_FOUND: 'errNotFound',
  BUSINESS_NOT_FOUND: 'errNotFound',
  USER_NOT_FOUND: 'errNotFound',
  COMMENT_NOT_FOUND: 'errNotFound',
  AI_DAILY_LIMIT: 'errAiLimit',
  AI_BUSY: 'errAiBusy',
  AI_UNAVAILABLE: 'errAiUnavailable',
  AI_REFUSED: 'errAiRefused',
  AI_NOT_CONFIGURED: 'errAiNotConfigured',
  NOT_AUTHOR: 'errNotAllowed',
  NOT_OWNER: 'errNotAllowed',
  ADMIN_ONLY: 'errNotAllowed',
};

export const isApiMissing = (e: unknown): e is ApiMissing => e instanceof ApiMissing;

/** Titre et texte à montrer pour une erreur (écran d'erreur ou alerte). */
export function describeError(e: unknown): { title: string; body?: string } {
  if (isApiMissing(e)) return { title: t('errApiMissingTitle'), body: t('errApiMissingBody') };
  if (e instanceof ApiError && CODES[e.code]) return { title: t(CODES[e.code]) };
  return { title: t('errorGeneric') };
}

/** Message d'une ligne, pour un champ de formulaire. */
export function errorMessage(e: unknown): string {
  const d = describeError(e);
  return d.body ? `${d.title}. ${d.body}` : d.title;
}

/** Alerte après une action qui a échoué (bouton, menu). */
export function showError(e: unknown) {
  const d = describeError(e);
  if (Platform.OS === 'web') globalThis.alert?.(d.body ? `${d.title}\n${d.body}` : d.title);
  else Alert.alert(d.title, d.body);
}
