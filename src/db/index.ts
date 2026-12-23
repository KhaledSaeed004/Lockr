import { env } from "@/utils/env"
import { drizzle } from "drizzle-orm/postgres-js"
import postgres from "postgres"

const connString = env.DATABASE_URL

const globalForDB = globalThis as unknown as {
    conn: postgres.Sql | undefined
}

const conn = globalForDB.conn ?? postgres(connString, { prepare: false })

if (env.NODE_ENV !== "production") {
    globalForDB.conn = conn;
}

export const db = drizzle(conn)