export function registerKeyBindings(target: HTMLElement) {
  target.addEventListener('keydown', e => {
    if (e.ctrlKey && e.key === 'c') console.log('Copy');
    if (e.ctrlKey && e.key === 'v') console.log('Paste');
  });
}
