import { db } from "."
import { bookings, seats, showtimes, venues } from "./schema"

async function seed() {
    console.log("Seeding database...")

    await db.delete(bookings);
    await db.delete(showtimes);
    await db.delete(seats);
    await db.delete(venues);

    const [venue] = await db.insert(venues).values({ name: "Grand Theater" }).returning()

    const seatValues = Array.from({ length: 10 }, (_, i) => ({
        venueId: venue.id,
        rowLabel: "A",
        seatNumber: i + 1,
    }))
    const insertedSeats = await db.insert(seats).values(seatValues).returning();

    const [showtime] = await db.insert(showtimes)
        .values({
            venueId: venue.id,
            title: "Dune: Part Three — IMAX",
            startsAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        })
        .returning();

    console.log("Seed complete!");
    console.log({
        venueId: venue.id,
        showtimeId: showtime.id,
        seatIds: insertedSeats.map((s) => ({ id: s.id, label: `${s.rowLabel}${s.seatNumber}` })),
    });

    process.exit(0);
}

seed().catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
});