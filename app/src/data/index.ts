import { meStore } from '@/core/me';
import { session } from '@/core/session';
import { tokens } from './api/api';
import { apiRepositories } from './api/repositories';
import { mockRepositories } from './mock/repositories';
import type { Repositories } from './repositories';

/**
 * Données du vrai serveur par défaut. EXPO_PUBLIC_DATA=mock : anciennes données fictives
 * (messagerie seule, pour travailler sans serveur).
 */
export const DATA_MODE: 'mock' | 'api' = process.env.EXPO_PUBLIC_DATA === 'mock' ? 'mock' : 'api';

export const repos: Repositories = DATA_MODE === 'api' ? apiRepositories : mockRepositories;

if (DATA_MODE === 'api') {
  session.setLogoutHandler(async () => {
    await apiRepositories.auth.logout();
    meStore.clear();
    // Réponses de l'API gardées hors ligne : on les oublie pour le compte suivant.
    if (typeof navigator !== 'undefined' && navigator.serviceWorker?.controller) {
      navigator.serviceWorker.controller.postMessage({ type: 'CLEAR_USER_CACHE' });
    }
  });
  // Jeton de renouvellement refusé ou absent : retour à l'accueil.
  tokens.onSignedOut(() => void session.logout());
}
