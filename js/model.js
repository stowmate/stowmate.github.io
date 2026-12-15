// Datenmodell eines Törns. Hält alles im Speicher und schreibt jede Änderung
// sofort in IndexedDB.
//
// trip  { id, name, createdAt, updatedAt, nextNo }
// level { id, tripId, name, order, image: {type, data}, w, h }
// spot  { id, tripId, levelId, no, name, x, y (0..1 relativ zum Bild), photo|null, createdAt }
// item  { id, tripId, spotId, name, cat|null, empty, createdAt }
// Plan, Stauplatz und Sache haben zusätzlich updatedAt (zuletzt geändert), und trip.deleted
// merkt sich Gelöschtes – beides braucht das Zusammenführen mehrerer Handys.
import * as db from './db.js';
import { uid } from './util.js';

export async function listTrips() {
  const trips = await db.getAll('trips');
  return trips.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
}

export async function tripStats(tripId) {
  const [levels, spots, items] = await Promise.all(
    ['levels', 'spots', 'items'].map((s) => db.countByTrip(s, tripId)),
  );
  return { levels, spots, items };
}

export async function createTrip(name) {
  const now = Date.now();
  const trip = { id: uid(), name, createdAt: now, updatedAt: now, nextNo: 1 };
  await db.write({ put: { trips: [trip] } });
  return trip;
}

export const deleteTrip = (id) => db.deleteTrip(id);

const byOrder = (a, b) => a.order - b.order;
const MAX_DELETED = 300;

export class TripModel {
  static async load(id) {
    const trip = await db.get('trips', id);
    if (!trip) return null;
    const [levels, spots, items] = await Promise.all(
      ['levels', 'spots', 'items'].map((s) => db.getAllByTrip(s, id)),
    );
    return new TripModel(trip, levels, spots, items);
  }

  constructor(trip, levels, spots, items) {
    this.trip = trip;
    this.levels = levels.sort(byOrder);
    this.spots = spots;
    this.items = items;
  }

  get id() {
    return this.trip.id;
  }

  level(id) {
    return this.levels.find((l) => l.id === id);
  }

  spot(id) {
    return this.spots.find((s) => s.id === id);
  }

  spotsOn(levelId) {
    return this.spots.filter((s) => s.levelId === levelId).sort((a, b) => a.no - b.no);
  }

  itemsAt(spotId) {
    return this.items.filter((i) => i.spotId === spotId).sort((a, b) => a.createdAt - b.createdAt);
  }

  emptyCount() {
    return this.items.filter((i) => i.empty).length;
  }

  /** Nummern laufen über den ganzen Törn, damit „Platz 7“ eindeutig ist. */
  nextNo() {
    return this.spots.reduce((m, s) => Math.max(m, s.no + 1), this.trip.nextNo || 1);
  }

  /** Löschung merken (k: 'l' Plan, 's' Platz, 'i' Sache), damit andere Handys sie übernehmen können. */
  noteDeleted(k, rec) {
    const list = (this.trip.deleted || []).filter((d) => d.id !== rec.id);
    list.push({ k, id: rec.id, n: rec.name, c: rec.createdAt || 0, at: Date.now() });
    this.trip.deleted = list.slice(-MAX_DELETED);
  }

  async commit(put = {}, del = {}) {
    this.trip.updatedAt = Date.now();
    await db.write({ put: { ...put, trips: [this.trip] }, del });
  }

  async rename(name) {
    this.trip.name = name;
    await this.commit();
  }

  // ---- Ebenen

  async addLevel({ name, image, w, h }) {
    const order = this.levels.reduce((m, l) => Math.max(m, l.order), -1) + 1;
    const level = { id: uid(), tripId: this.id, name, order, image, w, h, updatedAt: Date.now() };
    this.levels.push(level);
    await this.commit({ levels: [level] });
    return level;
  }

  async updateLevel(level, patch) {
    Object.assign(level, patch, { updatedAt: Date.now() });
    await this.commit({ levels: [level] });
  }

  async moveLevel(level, dir) {
    const i = this.levels.indexOf(level);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= this.levels.length) return;
    const other = this.levels[j];
    [level.order, other.order] = [other.order, level.order];
    this.levels.sort(byOrder);
    await this.commit({ levels: [level, other] });
  }

  async deleteLevel(level) {
    const spotIds = new Set(this.spots.filter((s) => s.levelId === level.id).map((s) => s.id));
    const itemIds = this.items.filter((i) => spotIds.has(i.spotId)).map((i) => i.id);
    this.noteDeleted('l', level);
    this.levels = this.levels.filter((l) => l !== level);
    this.spots = this.spots.filter((s) => !spotIds.has(s.id));
    this.items = this.items.filter((i) => !spotIds.has(i.spotId));
    await this.commit({}, { levels: [level.id], spots: [...spotIds], items: itemIds });
  }

  // ---- Stauplätze

  async addSpot(levelId, x, y, name) {
    const no = this.nextNo();
    const now = Date.now();
    const spot = { id: uid(), tripId: this.id, levelId, no, name, x, y, photo: null, createdAt: now, updatedAt: now };
    this.trip.nextNo = no + 1;
    this.spots.push(spot);
    await this.commit({ spots: [spot] });
    return spot;
  }

  /** Mehrere Stauplätze auf einmal (Vorlagen): list = [{ x, y, name }], fortlaufend nummeriert. */
  async addSpots(levelId, list) {
    const now = Date.now();
    let no = this.nextNo();
    const spots = list.map(({ x, y, name }) => ({ id: uid(), tripId: this.id, levelId, no: no++, name, x, y, photo: null, createdAt: now, updatedAt: now }));
    this.trip.nextNo = no;
    this.spots.push(...spots);
    await this.commit({ spots });
    return spots;
  }

  async updateSpot(spot, patch) {
    Object.assign(spot, patch, { updatedAt: Date.now() });
    await this.commit({ spots: [spot] });
  }

  async deleteSpot(spot) {
    const itemIds = this.items.filter((i) => i.spotId === spot.id).map((i) => i.id);
    this.noteDeleted('s', spot);
    this.spots = this.spots.filter((s) => s !== spot);
    this.items = this.items.filter((i) => i.spotId !== spot.id);
    // Wurde die höchste Nummer gelöscht (z. B. aus Versehen gesetzt), wird sie wieder frei.
    this.trip.nextNo = this.spots.reduce((m, s) => Math.max(m, s.no), 0) + 1;
    await this.commit({}, { spots: [spot.id], items: itemIds });
  }

  // ---- Sachen

  async addItem(spotId, name, cat = null) {
    const now = Date.now();
    const item = { id: uid(), tripId: this.id, spotId, name, cat, empty: false, createdAt: now, updatedAt: now };
    this.items.push(item);
    await this.commit({ items: [item] });
    return item;
  }

  async updateItem(item, patch) {
    Object.assign(item, patch, { updatedAt: Date.now() });
    await this.commit({ items: [item] });
  }

  async deleteItem(item) {
    this.noteDeleted('i', item);
    this.items = this.items.filter((i) => i !== item);
    await this.commit({}, { items: [item.id] });
  }

  async restoreItem(item) {
    if (!this.spot(item.spotId)) return;
    if (!this.items.includes(item)) this.items.push(item);
    this.trip.deleted = (this.trip.deleted || []).filter((d) => d.id !== item.id);
    await this.commit({ items: [item] });
  }
}
