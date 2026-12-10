import * as SQLite from 'expo-sqlite';
import type { OutboxItem, Repo } from './repo-types';
import type { ConversationSummary, Message } from './types';

let db: SQLite.SQLiteDatabase | null = null;
const conn = () => {
  if (!db) throw new Error('repo non initialisé');
  return db;
};

export const repo: Repo = {
  async init() {
    db ??= await SQLite.openDatabaseAsync('ohchatly.db');
    await db.execAsync(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS conversations (
        id TEXT PRIMARY KEY NOT NULL, json TEXT NOT NULL, updatedAt TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS messages (
        id TEXT PRIMARY KEY NOT NULL, conversationId TEXT NOT NULL, seq INTEGER NOT NULL,
        json TEXT NOT NULL);
      CREATE UNIQUE INDEX IF NOT EXISTS messages_conv_seq ON messages (conversationId, seq);
      CREATE TABLE IF NOT EXISTS outbox (
        clientId TEXT PRIMARY KEY NOT NULL, json TEXT NOT NULL, createdAt TEXT NOT NULL);
    `);
  },

  async loadConversations() {
    const rows = await conn().getAllAsync<{ json: string }>(
      'SELECT json FROM conversations ORDER BY updatedAt DESC',
    );
    return rows.map((r) => JSON.parse(r.json) as ConversationSummary);
  },

  async saveConversations(list) {
    const d = conn();
    await d.withTransactionAsync(async () => {
      await d.runAsync('DELETE FROM conversations');
      for (const c of list) {
        await d.runAsync('INSERT INTO conversations (id, json, updatedAt) VALUES (?, ?, ?)', [
          c.id,
          JSON.stringify(c),
          c.updatedAt,
        ]);
      }
    });
  },

  async loadMessages(conversationId, limit) {
    const rows = await conn().getAllAsync<{ json: string }>(
      'SELECT json FROM messages WHERE conversationId = ? ORDER BY seq DESC LIMIT ?',
      [conversationId, limit],
    );
    return rows.reverse().map((r) => JSON.parse(r.json) as Message);
  },

  async upsertMessages(messages: Message[]) {
    if (messages.length === 0) return;
    const d = conn();
    await d.withTransactionAsync(async () => {
      for (const m of messages) {
        await d.runAsync(
          'INSERT OR REPLACE INTO messages (id, conversationId, seq, json) VALUES (?, ?, ?, ?)',
          [m.id, m.conversationId, m.seq, JSON.stringify(m)],
        );
      }
    });
  },

  async clearMessages(conversationId) {
    await conn().runAsync('DELETE FROM messages WHERE conversationId = ?', [conversationId]);
  },

  async listOutbox() {
    const rows = await conn().getAllAsync<{ json: string }>(
      'SELECT json FROM outbox ORDER BY createdAt ASC',
    );
    return rows.map((r) => JSON.parse(r.json) as OutboxItem);
  },

  async putOutbox(item) {
    await conn().runAsync('INSERT OR REPLACE INTO outbox (clientId, json, createdAt) VALUES (?, ?, ?)', [
      item.clientId,
      JSON.stringify(item),
      item.createdAt,
    ]);
  },

  async removeOutbox(clientId) {
    await conn().runAsync('DELETE FROM outbox WHERE clientId = ?', [clientId]);
  },

  async clearAll() {
    await conn().execAsync('DELETE FROM conversations; DELETE FROM messages; DELETE FROM outbox;');
  },
};
