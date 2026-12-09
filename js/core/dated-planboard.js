/* Date projections for reservation intervals and single-day assignments. */
(() => {
  function days(start, end, entries, includeWeekend = false) {
    const groups = new Map();
    const cursor = new Date(start + "T12:00:00Z");
    for (;cursor.toISOString().slice(0,10) <= end;cursor.setUTCDate(cursor.getUTCDate()+1)) {
      if (includeWeekend || (cursor.getUTCDay() !== 0 && cursor.getUTCDay() !== 6)) {
        groups.set(cursor.toISOString().slice(0,10), []);
      }
    }
    for (const {start:from, end:through, item} of entries) {
      if (!from || !through || from > through || from > end || through < start) continue;
      const date = new Date((from < start ? start : from) + "T12:00:00Z");
      const last = through < end ? through : end;
      for (;date.toISOString().slice(0,10) <= last;date.setUTCDate(date.getUTCDate()+1)) {
        groups.get(date.toISOString().slice(0,10))?.push(item);
      }
    }
    return groups;
  }
  globalThis.CWSDatedPlanboard = Object.freeze({days});
})();
