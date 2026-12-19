// iPadOS can report a desktop user agent and a fine pointer with a trackpad.
export const mobileRendering = typeof window !== 'undefined' && (
  window.matchMedia?.('(pointer: coarse)').matches ||
  /iPad|iPhone|Android/i.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
);

export const surfaceTextureSize = mobileRendering ? 512 : 1024;
