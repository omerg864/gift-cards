import { Injectable } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import { Connection } from 'mongoose';

const TIMEOUT_MS = 2000;
const REMEMBER_MS = 10 * 1000;

@Injectable()
export class HealthService {
  private last?: { askedAt: number; answer: Promise<boolean> };

  constructor(@InjectConnection() private readonly connection: Connection) {}

  /** Asks the database at most once in 10 seconds, however many call. */
  isUp(): Promise<boolean> {
    if (!this.last || Date.now() - this.last.askedAt >= REMEMBER_MS) {
      this.last = { askedAt: Date.now(), answer: this.databaseAnswers() };
    }
    return this.last.answer;
  }

  private async databaseAnswers(): Promise<boolean> {
    let timer: NodeJS.Timeout | undefined;
    try {
      const { db } = this.connection;
      if (!db) return false;
      const tooLate = new Promise<never>((_resolve, reject) => {
        timer = setTimeout(
          () => reject(new Error('The database took too long')),
          TIMEOUT_MS,
        );
      });
      await Promise.race([db.admin().ping(), tooLate]);
      return true;
    } catch {
      return false;
    } finally {
      clearTimeout(timer);
    }
  }
}
