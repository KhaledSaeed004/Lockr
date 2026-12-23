import { integer, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";

export const venues = pgTable("venue", {
    id: uuid("id").defaultRandom().primaryKey(),
    name: text("name").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
})

export const seats = pgTable("seat", {
    id: uuid("id").defaultRandom().primaryKey(),
    venueId: uuid("venue_id").notNull().references(() => venues.id, { onDelete: "cascade" }),
    rowLabel: text("row_label").notNull(),
    seatNumber: integer("seat_number").notNull(),
}, (table) => [
    uniqueIndex("seat_venue_row_num_idx").on(
        table.venueId,
        table.rowLabel,
        table.seatNumber
    )
])

export const showtimes = pgTable("showtime", {
    id: uuid("id").defaultRandom().primaryKey(),
    venueId: uuid("venue_id").notNull().references(() => venues.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
})

export const bookings = pgTable("booking", {
    id: uuid("id").defaultRandom().primaryKey(),
    showtimeId: uuid("showtime_id").notNull().references(() => showtimes.id, { onDelete: "cascade" }),
    seatId: uuid("seat_id").notNull().references(() => seats.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
    uniqueIndex("booking_showtime_seat_unique").on(
        table.showtimeId,
        table.seatId
    )
])

