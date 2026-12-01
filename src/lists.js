export const trips = {
  beach: {
    label: 'Beach', name: 'Beach trip',
    items: ['Swimsuit', 'Sunscreen', 'Sunglasses', 'Hat', 'Beach towel', 'Sandals', 'Water bottle', 'Dry bag', 'Change of clothes'],
  },
  ski: {
    label: 'Ski', name: 'Ski trip',
    items: ['Base layers', 'Ski jacket', 'Snow pants', 'Ski socks', 'Gloves', 'Goggles', 'Helmet', 'Neck warmer', 'Lift pass', 'Lip balm'],
  },
  business: {
    label: 'Business', name: 'Business trip',
    items: ['Work outfits', 'Dress shoes', 'Laptop', 'Laptop charger', 'Phone charger', 'Travel documents', 'Notebook and pen', 'Toiletries', 'Headphones'],
  },
  weekend: {
    label: 'Weekend', name: 'Weekend trip',
    items: ['Change of clothes', 'Underwear', 'Socks', 'Sleepwear', 'Toiletries', 'Phone charger', 'Wallet and ID', 'Water bottle'],
  },
  kids: {
    label: 'Kids', name: 'Trip with kids',
    items: ['Extra outfits', 'Sleepwear', 'Snacks', 'Water bottles', 'Comfort toy', 'Wipes', 'First-aid kit', 'Games or books', 'Diapers if needed', 'Wet bag'],
  },
};

export const storageKey = 'pack.lists.v1';

export function tripList(type) {
  const trip = trips[type];
  return { name: trip.name, items: trip.items.map(text => ({ text, checked: false })) };
}

export function initialState() {
  return { draft: tripList('weekend'), activeId: null, trip: 'weekend', saved: [], dirty: false };
}

function validList(list) {
  return list && typeof list.name === 'string' && Array.isArray(list.items) &&
    list.items.every(item => item && typeof item.text === 'string' && typeof item.checked === 'boolean');
}

export function readState(storage) {
  const value = storage.getItem(storageKey);
  if (value === null) return initialState();
  const state = JSON.parse(value);
  if (!state || !validList(state.draft) || !Array.isArray(state.saved) ||
      !state.saved.every(list => validList(list) && typeof list.id === 'string') ||
      (state.activeId !== null && !state.saved.some(list => list.id === state.activeId)) ||
      (state.trip !== null && !Object.hasOwn(trips, state.trip)) ||
      (Object.hasOwn(state, 'dirty') && typeof state.dirty !== 'boolean')) {
    throw new Error('Invalid saved lists');
  }
  if (!Object.hasOwn(state, 'dirty')) {
    const baseline = state.saved.find(list => list.id === state.activeId) ??
      (state.trip === null ? null : tripList(state.trip));
    state.dirty = !baseline || baseline.name !== state.draft.name ||
      JSON.stringify(baseline.items) !== JSON.stringify(state.draft.items);
  }
  return state;
}

export function writeState(storage, state) {
  storage.setItem(storageKey, JSON.stringify(state));
}

export function withLatestSaved(storage, state) {
  const { saved } = readState(storage);
  const activeId = saved.some(list => list.id === state.activeId) ? state.activeId : null;
  return { ...state, saved, activeId };
}

export function persistState(storage, state, updateSaved) {
  const next = withLatestSaved(storage, state);
  updateSaved?.(next);
  writeState(storage, next);
  return next;
}

export function saveDraft(state) {
  const draft = structuredClone(state.draft);
  draft.name = draft.name.trim() || 'Packing list';
  const id = state.activeId ?? crypto.randomUUID();
  const saved = { ...draft, id };
  const index = state.saved.findIndex(list => list.id === id);
  if (index === -1) state.saved.unshift(saved);
  else state.saved[index] = saved;
  state.activeId = id;
  state.draft.name = draft.name;
  state.dirty = false;
}

export function keepDraft(outgoing, incoming) {
  const name = outgoing.draft.name.trim() || 'Packing list';
  saveDraft({
    activeId: null,
    draft: { ...outgoing.draft, name: `${name} (draft)` },
    saved: incoming.saved,
  });
}

export function openSaved(state, list) {
  const { id, ...draft } = list;
  state.draft = structuredClone(draft);
  state.activeId = id;
  state.trip = null;
  state.dirty = false;
}
