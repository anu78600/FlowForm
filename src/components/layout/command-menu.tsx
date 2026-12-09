"use client"

import { ArrowDown, ArrowUp, CornerDownLeft, Search } from "lucide-react"
import type { Route } from "next"
import { useRouter } from "next/navigation"
import { useEffect, useState, useSyncExternalStore } from "react"

import { Button } from "@/components/ui/button"
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command"
import { Kbd, KbdGroup } from "@/components/ui/kbd"

import { navActions, navItems, type NavLink } from "./nav-config"

const noSubscribe = () => () => {}

/** Apple keyboards say ⌘, the rest say Ctrl. The server cannot know, so it renders Ctrl. */
function useIsApple() {
  return useSyncExternalStore(
    noSubscribe,
    () => /Mac|iPhone|iPad|iPod/i.test(navigator.userAgent),
    () => false,
  )
}

/** Search or jump to any admin page or action. Opens with ⌘K or Ctrl+K from anywhere. */
export function CommandMenu() {
  const [open, setOpen] = useState(false)
  const router = useRouter()
  const isApple = useIsApple()

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key.toLowerCase() === "k" && (event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey) {
        event.preventDefault()
        setOpen((value) => !value)
      }
    }
    document.addEventListener("keydown", onKeyDown)
    return () => document.removeEventListener("keydown", onKeyDown)
  }, [])

  function go(href: Route) {
    setOpen(false)
    router.push(href)
  }

  function item(link: NavLink) {
    return (
      <CommandItem key={link.href} value={link.title} keywords={link.keywords} onSelect={() => go(link.href)}>
        <link.icon aria-hidden />
        <span className="truncate">{link.title}</span>
      </CommandItem>
    )
  }

  return (
    <CommandDialog
      open={open}
      onOpenChange={setOpen}
      description="Search for a page or an action, then press Enter"
      trigger={
        <Button
          variant="outline"
          aria-keyshortcuts="Meta+K Control+K"
          className="size-9 px-0 font-normal text-muted-foreground hover:text-foreground sm:w-56 sm:justify-start sm:gap-2 sm:px-3 lg:w-64"
        >
          <Search aria-hidden />
          <span className="sr-only whitespace-nowrap sm:not-sr-only">Search or jump to…</span>
          {/* From laptop width, where the button is wide enough for the label and the keys. */}
          <KbdGroup aria-hidden className="ml-auto hidden lg:inline-flex">
            <Kbd>{isApple ? "⌘" : "Ctrl"}</Kbd>
            <Kbd>K</Kbd>
          </KbdGroup>
        </Button>
      }
    >
      <Command loop>
        <CommandInput placeholder="Search pages and actions…" />
        <CommandList>
          <CommandEmpty>No pages or actions match.</CommandEmpty>
          <CommandGroup heading="Actions">{navActions.map(item)}</CommandGroup>
          <CommandGroup heading="Go to">{navItems.map(item)}</CommandGroup>
        </CommandList>
        <div
          aria-hidden
          className="hidden items-center gap-4 border-t border-border bg-muted/50 px-4 py-2.5 text-xs text-muted-foreground sm:flex"
        >
          <span className="flex items-center gap-1.5">
            <KbdGroup>
              <Kbd>
                <ArrowUp />
              </Kbd>
              <Kbd>
                <ArrowDown />
              </Kbd>
            </KbdGroup>
            to move
          </span>
          <span className="flex items-center gap-1.5">
            <Kbd>
              <CornerDownLeft />
            </Kbd>
            to open
          </span>
          <span className="ml-auto flex items-center gap-1.5">
            <Kbd>Esc</Kbd>
            to close
          </span>
        </div>
      </Command>
    </CommandDialog>
  )
}
