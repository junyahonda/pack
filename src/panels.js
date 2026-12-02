export function panelHistory(history, render) {
  const openPanels = () => history.state?.packPanels ?? [];
  return {
    sync() {
      render(openPanels());
    },
    set(id, open) {
      const previous = openPanels();
      if (previous.includes(id) === open) return;
      const next = open ? [...previous, id] : previous.filter(panel => panel !== id);
      if (previous.length === 0) history.pushState({ packPanels: next }, '');
      else if (next.length) history.replaceState({ packPanels: next }, '');
      else history.back();
      render(next);
    },
  };
}
