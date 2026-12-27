let deep = 0;

/**
 * Measures something on the page. On its way through the television the whole page is drawn small and tilted, and whatever asks for
 * its place then would get that of its picture on the glass: the 3D table would go there and stay. Here the page is where it
 * belongs for as long as `measure` takes. Nobody sees it, because nothing is painted in between.
 */
export function upright<T>(measure: () => T): T {
  const ui = deep || document.documentElement.dataset.journey ? document.getElementById('ui') : null;
  if (!ui) return measure();
  // An important rule is stronger than an animation.
  if (!deep++) ui.style.setProperty('transform', 'none', 'important');
  try {
    return measure();
  } finally {
    if (!--deep) ui.style.removeProperty('transform');
  }
}
