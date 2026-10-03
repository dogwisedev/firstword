// lib/core/db.ts — the one database client.
//
// Neon's HTTP driver: no connection pool to exhaust, which matters when hundreds of
// tenant runs execute in parallel. Multi-statement atomic writes go through db().batch().
// Created lazily so importing this module never throws at build time.
import { neon } from '@neondatabase/serverless';
import { drizzle, type NeonHttpDatabase } from 'drizzle-orm/neon-http';
import * as appSchema from '../../db/schema';
import * as authSchema from '../../db/auth-schema';

const schema = { ...authSchema, ...appSchema };

export type DB = NeonHttpDatabase<typeof schema>;
let client: DB | null = null;

export function db(): DB {
  if (client) return client;
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is not set');
  client = drizzle(neon(url), { schema });
  return client;
}

export { schema };
