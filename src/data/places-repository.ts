import type { SavedPlace } from '../features/account/types';
import type { Database } from './database';

type PlaceRow = { id: string; user_id: string; label: string; address: string };

const toPlace = (row: PlaceRow): SavedPlace => ({ id: row.id, userId: row.user_id, label: row.label, address: row.address });

/** The rider's saved places in the order they were added. */
export async function listPlaces(db: Database, userId: string): Promise<SavedPlace[]> {
  const { data, error } = await db.from('saved_places').select('*').eq('user_id', userId).order('created_at');
  if (error) throw error;
  return (data as PlaceRow[]).map(toPlace);
}

/** Saves a place for the signed-in rider and returns it as saved. */
export async function insertPlace(db: Database, place: Pick<SavedPlace, 'label' | 'address'>): Promise<SavedPlace> {
  const { data, error } = await db
    .from('saved_places')
    .insert({ label: place.label, address: place.address })
    .select()
    .single();
  if (error) throw error;
  return toPlace(data as PlaceRow);
}

/** Removes a place that belongs to `userId`. Returns false when no such place exists. */
export async function deletePlace(db: Database, id: string, userId: string): Promise<boolean> {
  const { data, error } = await db.from('saved_places').delete().eq('id', id).eq('user_id', userId).select('id');
  if (error) throw error;
  return (data?.length ?? 0) > 0;
}
