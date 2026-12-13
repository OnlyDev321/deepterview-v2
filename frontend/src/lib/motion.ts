export const EASE_OUT_EXPO = [0.22, 1, 0.36, 1] as const;

export const pageHeaderMotion = {
  initial: { opacity: 0, y: 14 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.22, ease: EASE_OUT_EXPO },
} as const;

export function pageSectionMotion(step = 1) {
  return {
    initial: { opacity: 0, y: 16 },
    animate: { opacity: 1, y: 0 },
    transition: {
      duration: 0.24,
      delay: Math.min(Math.max(step, 0) * 0.05, 0.12),
      ease: EASE_OUT_EXPO,
    },
  } as const;
}

export function cardItemMotion(index: number) {
  return {
    initial: { opacity: 0, y: 10 },
    animate: { opacity: 1, y: 0 },
    transition: {
      duration: 0.2,
      delay: Math.min(Math.max(index, 0) * 0.03, 0.15),
      ease: EASE_OUT_EXPO,
    },
  } as const;
}
