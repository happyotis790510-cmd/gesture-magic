// 假 hand.js
export function createHandRig() {} export function updateHandRig() {}
export function setSleeveColor(c) { window.__calls?.push({ name: 'setSleeveColor', args: '#' + c.toString(16) }); }
