import { createHmac } from 'node:crypto';
import { isAbsolute } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { ApiError } from './fineract.mjs';

const definitiveRejections = new Set([400, 401, 403, 404, 422]);
const unavailable = () => new ApiError(503, 'Savings intent storage is unavailable. Reconcile the original request before another submission.');

export function openSavingsIntents(path, secret) {
  if (!isAbsolute(path) || typeof secret !== 'string' || !/^[a-f\d]{64}$/i.test(secret)) {
    throw new Error('Savings intent storage requires an absolute database path and a 32-byte hexadecimal key.');
  }
  const key = Buffer.from(secret, 'hex');
  function fingerprint(label, value) {
    return createHmac('sha256', key).update(JSON.stringify([label, value])).digest('hex');
  }

  let db;
  try {
    db = new DatabaseSync(path);
  } catch {
    throw new Error('Could not open the savings intent database. Check the configured persistent mount and service user permissions.');
  }
  try {
    db.exec(`
      PRAGMA busy_timeout = 1000;
      PRAGMA synchronous = FULL;
      CREATE TABLE IF NOT EXISTS savings_intent_metadata (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        key_check TEXT NOT NULL
      ) STRICT;
      CREATE TABLE IF NOT EXISTS savings_intents (
        bank_scope TEXT NOT NULL,
        intent_key TEXT NOT NULL,
        account_fingerprint TEXT NOT NULL,
        request_fingerprint TEXT NOT NULL,
        state TEXT NOT NULL CHECK (state IN ('dispatching','unknown','accepted','pending','rejected')),
        resource_id INTEGER,
        command_id INTEGER,
        PRIMARY KEY (bank_scope, intent_key)
      ) STRICT;
      CREATE UNIQUE INDEX IF NOT EXISTS savings_intents_unresolved_account
        ON savings_intents (bank_scope, account_fingerprint)
        WHERE state IN ('dispatching','unknown','pending');
    `);
    const check = fingerprint('intent-store-key-v1', null);
    db.prepare('INSERT INTO savings_intent_metadata (id, key_check) VALUES (1, ?) ON CONFLICT (id) DO NOTHING').run(check);
    if (db.prepare('SELECT key_check FROM savings_intent_metadata WHERE id = 1').get().key_check !== check) {
      throw new Error('The savings intent storage key does not match the existing database.');
    }
  } catch (error) {
    db.close();
    throw error;
  }

  const lookup = db.prepare(`
    SELECT request_fingerprint, state, resource_id, command_id
    FROM savings_intents WHERE bank_scope = ? AND intent_key = ?
  `);
  const unresolved = db.prepare(`
    SELECT 1 FROM savings_intents
    WHERE bank_scope = ? AND account_fingerprint = ? AND state IN ('dispatching','unknown','pending')
  `);
  const insert = db.prepare(`
    INSERT INTO savings_intents (bank_scope, intent_key, account_fingerprint, request_fingerprint, state)
    VALUES (?, ?, ?, ?, 'dispatching')
  `);
  const settle = db.prepare(`
    UPDATE savings_intents SET state = ?, resource_id = ?, command_id = ?
    WHERE bank_scope = ? AND intent_key = ? AND state = 'dispatching'
  `);
  const active = new Set();

  function claim(scope, intent, account, request) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const existing = lookup.get(scope, intent);
      if (existing) {
        if (existing.request_fingerprint !== request) {
          throw new ApiError(409, 'This savings request reference is already bound to a different intent.');
        }
        db.exec('COMMIT');
        return existing;
      }
      if (unresolved.get(scope, account)) {
        throw new ApiError(409, 'An unresolved savings intent already exists for this account. Reconcile it before submitting again.');
      }
      insert.run(scope, intent, account, request);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  async function submit({ bank, tenant, actorId, clientId, accountId, command, body, idempotencyKey }, dispatch, authorizeReplay) {
    const scope = fingerprint('bank-v1', [bank, tenant]);
    const intent = fingerprint('intent-key-v1', idempotencyKey.toLowerCase());
    const account = fingerprint('savings-account-v1', accountId);
    const fields = Object.keys(body).sort().map(name => [name, body[name]]);
    const request = fingerprint('savings-request-v1', [actorId, clientId, accountId, command, fields]);
    const activeId = scope + intent;
    let existing;
    try {
      existing = claim(scope, intent, account, request);
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw unavailable();
    }

    if (existing?.state === 'accepted' || existing?.state === 'pending') {
      await authorizeReplay();
      return { resourceId: existing.resource_id, commandId: existing.command_id };
    }
    if (existing?.state === 'rejected') {
      throw new ApiError(409, 'The native service rejected this savings intent. Review it before creating a new intent.');
    }
    if (existing) {
      if (active.has(activeId)) throw new ApiError(409, 'This savings intent is still in progress.');
      throw new ApiError(409, 'This savings intent requires reconciliation before another submission.');
    }

    function record(state, resourceId = null, commandId = null) {
      try {
        if (settle.run(state, resourceId, commandId, scope, intent).changes !== 1) throw unavailable();
      } catch {
        throw unavailable();
      }
    }

    active.add(activeId);
    try {
      let result;
      try {
        result = await dispatch();
      } catch (error) {
        const rejected = error instanceof ApiError && definitiveRejections.has(error.status);
        record(rejected ? 'rejected' : 'unknown');
        throw error;
      }
      record(result.resourceId === null ? 'pending' : 'accepted', result.resourceId, result.commandId);
      return result;
    } finally {
      active.delete(activeId);
    }
  }

  return { submit, close: () => db.close() };
}
