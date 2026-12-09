"use client"

import { Search, X } from "lucide-react"
import type { Route } from "next"
import { useRouter } from "next/navigation"
import { createContext, use, useEffect, useRef, useState, useTransition, type ReactNode } from "react"

import { Input } from "@/components/ui/input"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Spinner } from "@/components/ui/spinner"
import {
  FORM_LIST_SORT_LABELS,
  FORM_LIST_SORTS,
  FORM_SEARCH_MAX_LENGTH,
  formListHref,
  type FormCategory,
  type FormListParams,
  type FormListSort,
} from "@/lib/forms/list"
import { cn } from "@/lib/utils"

interface ListNavigation {
  pending: boolean
  go: (href: Route) => void
}

const ListNavigationContext = createContext<ListNavigation | null>(null)

/**
 * Holds the list's navigation: the toolbar replaces the address (so the back
 * button isn't filled with every keystroke) inside a transition, and the
 * results dim while the next page loads (design system §9, "Refetch").
 */
export function FormsListNavigation({ children }: { children: ReactNode }) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const go = (href: Route) => startTransition(() => router.replace(href, { scroll: false }))
  return <ListNavigationContext value={{ pending, go }}>{children}</ListNavigationContext>
}

function useListNavigation(): ListNavigation {
  const navigation = use(ListNavigationContext)
  if (!navigation) throw new Error("useListNavigation needs <FormsListNavigation>.")
  return navigation
}

/** The results, dimmed while the list is being refreshed. */
export function FormsListResults({ children }: { children: ReactNode }) {
  const { pending } = useListNavigation()
  return (
    <div aria-busy={pending} className={cn("transition-opacity duration-150", pending && "opacity-60")}>
      {children}
    </div>
  )
}

const SEARCH_DELAY_MS = 300

export function FormsToolbar({ params, categories }: { params: FormListParams; categories: FormCategory[] }) {
  const { pending, go } = useListNavigation()
  const [query, setQuery] = useState(params.q)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  // When the address changes, the box follows it only if something else changed
  // it (the back button, a link). Results arriving for this box's own search
  // mustn't overwrite what was typed since.
  const [requested, setRequested] = useState(params.q)
  const [addressQuery, setAddressQuery] = useState(params.q)
  if (params.q !== addressQuery) {
    setAddressQuery(params.q)
    if (params.q !== requested) {
      setRequested(params.q)
      setQuery(params.q)
    }
  }

  useEffect(() => () => clearTimeout(timer.current), [])

  function search(value: string, delay = SEARCH_DELAY_MS) {
    setQuery(value)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => {
      const next = value.trim()
      if (next === params.q) return
      setRequested(next)
      go(formListHref(params, { q: next }))
    }, delay)
  }

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
      <form
        role="search"
        className="relative min-w-0 flex-1 sm:max-w-sm"
        onSubmit={(event) => {
          event.preventDefault()
          search(query, 0)
        }}
      >
        <label htmlFor="forms-search" className="sr-only">
          Search forms
        </label>
        <Search
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
        <Input
          id="forms-search"
          type="search"
          value={query}
          onChange={(event) => search(event.target.value)}
          placeholder="Search by title or link name"
          maxLength={FORM_SEARCH_MAX_LENGTH}
          autoComplete="off"
          className="pr-9 pl-9 [&::-webkit-search-cancel-button]:hidden"
        />
        {query ? (
          <button
            type="button"
            onClick={() => search("", 0)}
            className="absolute top-1/2 right-2 flex size-6 -translate-y-1/2 items-center justify-center rounded-sm text-muted-foreground hover:bg-muted hover:text-foreground"
            aria-label="Clear the search"
          >
            <X className="size-3.5" aria-hidden />
          </button>
        ) : null}
      </form>

      <div className="flex items-center gap-2 sm:ml-auto">
        {pending ? <Spinner className="text-muted-foreground" aria-label="Updating the list" /> : null}
        {categories.length > 0 ? (
          <>
            <label htmlFor="forms-category" className="sr-only">
              Category
            </label>
            <NativeSelect
              id="forms-category"
              value={params.category ?? ""}
              onChange={(event) => go(formListHref(params, { category: event.target.value || null }))}
              className="w-full sm:w-44"
            >
              <NativeSelectOption value="">All categories</NativeSelectOption>
              {categories.map((category) => (
                <NativeSelectOption key={category.id} value={category.id}>
                  {category.name}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </>
        ) : null}
        <label htmlFor="forms-sort" className="sr-only">
          Sort by
        </label>
        <NativeSelect
          id="forms-sort"
          value={params.sort}
          onChange={(event) => go(formListHref(params, { sort: event.target.value as FormListSort }))}
          className="w-full sm:w-44"
        >
          {FORM_LIST_SORTS.map((sort) => (
            <NativeSelectOption key={sort} value={sort}>
              {FORM_LIST_SORT_LABELS[sort]}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </div>
    </div>
  )
}
