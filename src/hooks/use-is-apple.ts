import { useSyncExternalStore } from "react"

const noSubscribe = () => () => {}

/** Apple keyboards say ⌘, the rest say Ctrl. The server cannot know, so it renders Ctrl. */
export function useIsApple() {
  return useSyncExternalStore(
    noSubscribe,
    () => /Mac|iPhone|iPad|iPod/i.test(navigator.userAgent),
    () => false,
  )
}
