import type { SavedPlace } from '../features/account/types';
import type { Database } from './database';

type PlaceRow = { id: string; user_id: string; label: string; address: string };

/** The rider's saved places in the order they were added. */
export async function listPlaces(db: Database, userId: string): Promise<SavedPlace[]> {
  const rows = await db.getAllAsync<PlaceRow>('SELECT * FROM saved_places WHERE user_id = ? ORDER BY rowid', userId);
  return rows.map((row) => ({ id: row.id, userId: row.user_id, label: row.label, address: row.address }));
}

export async function insertPlace(db: Database, place: SavedPlace): Promise<void> {
  await db.runAsync(
    'INSERT INTO saved_places (id, user_id, label, address) VALUES (?, ?, ?, ?)',
    place.id,
    place.userId,
    place.label,
    place.address
  );
}

/** Removes a place that belongs to `userId`. Returns false when no such place exists. */
export async function deletePlace(db: Database, id: string, userId: string): Promise<boolean> {
  const result = await db.runAsync('DELETE FROM saved_places WHERE id = ? AND user_id = ?', id, userId);
  return result.changes > 0;
}
