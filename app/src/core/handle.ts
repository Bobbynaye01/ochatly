/** « @nom » ou rien : en mode API, le serveur n'a pas encore de noms d'utilisateur. */
export const at = (username: string | null | undefined) => (username ? `@${username}` : '');
