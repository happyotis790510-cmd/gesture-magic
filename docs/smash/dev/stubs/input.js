// 假 input.js：HAND 由測試腳本直接改
export const HAND = { mode: 'cam', present: true, gesture: null, raw: null, aim: { x: .5, y: .5 }, vel: { x: 0, y: 0 }, push: 0, pinchAmt: 0, landmarks: null, touchDown: false };
export async function initCamera() {} export function stopCamera() {} export function update() {}
export function setTouchGesture(g) { window.__calls?.push({ name: 'setTouchGesture', args: g }); }
export function attachTouch() {} export function drawPreview() {}
