// Shared keyboard scrolling for both views. `edge(dir)` lets Single layout turn the page at the edges.
export function keyScroll(scroller, kind, edge) {
  const h = scroller.clientHeight;
  const atTop = scroller.scrollTop <= 1;
  const atBottom = scroller.scrollTop + h >= scroller.scrollHeight - 2;
  const by = (top, left = 0) => scroller.scrollBy({ top, left, behavior: 'instant' });
  switch (kind) {
    case 'pagedown': if (atBottom && edge?.(1)) return; by(h * 0.9); break;
    case 'pageup': if (atTop && edge?.(-1)) return; by(-h * 0.9); break;
    case 'down': if (atBottom && edge?.(1)) return; by(60); break;
    case 'up': if (atTop && edge?.(-1)) return; by(-60); break;
    case 'left': by(0, -80); break;
    case 'right': by(0, 80); break;
    case 'home': scroller.scrollTo({ top: 0, behavior: 'instant' }); break;
    case 'end': scroller.scrollTo({ top: scroller.scrollHeight, behavior: 'instant' }); break;
    default: break;
  }
}
