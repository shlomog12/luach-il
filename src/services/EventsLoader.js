// Decides which date ranges of Google events to fetch, and publishes the result
// to EventsStore: the upcoming window (for the events list) plus every month the
// user displays (for the grid and day card), past months included. Months are
// fetched on first display and kept until the next refresh().

import { fetchCalendarList, fetchEvents } from './GoogleCalendarService.js';
import * as EventsStore from '../state/EventsStore.js';

export class EventsLoader {
  /**
   * @param {{getToken: () => string|null, getUpcomingRange: () => DateRange, getDisplayedRange: () => DateRange}} deps
   * @typedef {{from: Date, to: Date}} DateRange `to` is exclusive
   */
  constructor({ getToken, getUpcomingRange, getDisplayedRange }) {
    this.getToken = getToken;
    this.getUpcomingRange = getUpcomingRange;
    this.getDisplayedRange = getDisplayedRange;
    /** Replaced by every refresh; results of an older snapshot are dropped. */
    this.snapshot = null;
  }

  /**
   * Discards what was loaded and fetches it anew.
   * @returns {Promise<object[]>} the user's calendars
   */
  async refresh() {
    const snapshot = { calendars: null, ranges: [], events: new Map() };
    this.snapshot = snapshot;
    snapshot.calendars = await fetchCalendarList(this.getToken());
    await Promise.all([
      this._load(snapshot, this.getUpcomingRange()),
      this._load(snapshot, this.getDisplayedRange()),
    ]);
    return snapshot.calendars;
  }

  /** Fetches the displayed month, unless it's already loaded (or being loaded). */
  async loadDisplayed() {
    if (!this.snapshot?.calendars || !this.getToken()) return;
    await this._load(this.snapshot, this.getDisplayedRange());
  }

  async _load(snapshot, range) {
    if (snapshot.ranges.some(r => r.from <= range.from && r.to >= range.to)) return;
    snapshot.ranges.push(range);
    const events = await fetchEvents(this.getToken(), snapshot.calendars, range);
    if (snapshot !== this.snapshot) return;
    // Ranges may overlap, so the same event can arrive more than once.
    events.forEach(ev => snapshot.events.set(`${ev.calendarId}|${ev.id}`, ev));
    EventsStore.setEvents([...snapshot.events.values()].sort((a, b) => a.date - b.date));
  }
}
