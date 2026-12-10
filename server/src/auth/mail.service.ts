import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

// Envoi des codes de vérification. En développement (MAIL_MODE=log), le code est écrit
// dans les logs. Un vrai fournisseur SMTP sera branché ici avant la bêta.
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);

  constructor(private readonly config: ConfigService) {}

  async sendVerificationCode(email: string, code: string): Promise<void> {
    const mode = this.config.get<string>('MAIL_MODE', 'log');
    if (mode === 'log') {
      this.logger.log(`Code de vérification pour ${email} : ${code}`);
      return Promise.resolve();
    }
    throw new Error(`MAIL_MODE "${mode}" non pris en charge pour l'instant`);
  }
}
