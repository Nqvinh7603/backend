# Polish checklist (apps/web)

Every interactive control on SteelReed goes through this list before it ships: search boxes, filters, selects, tabs, pagination, forms, buttons, lists.
The first pass (27/11/2026) covered the whole site except the interview question reader page, which is being rebuilt on `feat/reader-focus`. Its findings are in the table at the bottom.

Shared building blocks (use these, don't write new ones):

| Need | Use |
| --- | --- |
| Debounce | `lib/debounce.ts` (`debounce`, `SEARCH_DEBOUNCE_MS = 220`) |
| Search box state + URL | `lib/use-search-field.ts` (wraps `lib/search-session.ts`) + `components/ui/search-input.tsx` |
| Filter / sort / tab / page in the URL | `lib/url-state.ts` (`useUrlParams`, `patchSearch`, `readEnum`, `readPage`) |
| Copy button | `lib/use-copy.ts` (`useCopy`, `copyText` with the textarea fallback) |
| Date / number locale | `lib/format.ts` (`intlLocale`: `vi-VN`, `en-US`) |
| Toast | `toast` from `sonner` (the `<Toaster>` is mounted once in `app/[lang]/layout.tsx`) |
| Admin list states | `features/admin/list-states.tsx` (`TableSkeleton`, `LoadError`) and `ListState` in `pro-panel.tsx` |

## 1. Search and filter inputs

- [ ] Typing-driven filtering is debounced (about 200–250 ms; we use 220 ms). One filter run and one URL write per pause, not per key.
- [ ] Enter commits at once. Esc clears the box (a second Esc goes on to close the dialog). There is a × button while the box has text, and it puts focus back in the box.
- [ ] No layout jump while filtering: the × has a reserved slot (`pr-10`), and the result-count line has a fixed height.
- [ ] The result count is in an `aria-live="polite"` element.
- [ ] Matching ignores Vietnamese diacritics ("giao dich" finds "giao dịch").

## 2. State in the URL

- [ ] Filter, search, sort, tab and page live in the query string. Default values are left out so URLs stay short.
- [ ] The first commit of a typing burst uses `pushState`, and later commits in the same burst use `replaceState`. Back goes to the state before the search, not back one letter at a time.
- [ ] Selects, tabs and pages use `pushState`, so each one is a Back step. Back and Forward restore the box text (`useSearchField` syncs from the URL).
- [ ] A component that reads `useSearchParams` sits in `<Suspense>`, and its fallback has the same layout (static frame or skeleton). This is required under `cacheComponents`.
- [ ] Unknown values from old or hand-typed links fall back to the default (`readEnum`, `readPage`).

## 3. Loading, empty and error states (every client-fetched block)

- [ ] Loading uses a skeleton with the same rhythm and height as the real content. A spinner alone is not enough, and loading must not cause a layout shift.
- [ ] Empty states say why the list is empty and give a next action ("Xoá bộ lọc", "Học vài câu để lên bảng", links to Posts or Interview).
- [ ] Errors say what failed and offer a **Thử lại** button that really refetches. A promise cache drops the failed promise first.
- [ ] Out-of-order responses are discarded: number each request, or cancel it in the effect cleanup.

## 4. Buttons

- [ ] Submit buttons are disabled while pending, show a spinner (`LoaderCircle`) and `aria-busy`, and guard against double submit in the handler too.
- [ ] Success and failure of an action show a toast (sonner). Destructive list actions offer Undo when possible (Saved → "Hoàn tác").
- [ ] The keyboard focus ring is visible. The global `:focus-visible` outline in `globals.css` covers hand-made links and buttons, and shadcn parts keep their own ring.
- [ ] Tap targets are at least 24 px everywhere, and primary actions on mobile are at least 44 px (`h-11`).

## 5. Forms

- [ ] Validation messages are inline next to the field, the field gets `aria-invalid` and `aria-describedby`, and the input is kept after an error.
- [ ] The first field gets autofocus where the page is only the form (login, signup, reset). Don't autofocus on content pages.
- [ ] Use the correct `type`, `inputMode` and `autoComplete`: `email`, `current-password`, `new-password`, `one-time-code`, `name`, and `off` for search boxes.
- [ ] ⌘/Ctrl+Enter submits a textarea (comments).

## 6. Perceived performance

- [ ] Images and covers sit in fixed aspect boxes (`aspect-video`, explicit width and height). Images below the fold use `loading="lazy"`, and the LCP image uses `fetchPriority="high"`.
- [ ] Links in long lists use `prefetch={false}`. Main navigation and cards keep the default viewport prefetch.
- [ ] Filtering memoizes on primitive keys, not on a fresh object each render. Big list rows are `memo`, so a filter only mounts or unmounts rows. Long groups use `content-visibility: auto`.
- [ ] Measure INP before and after on any list over about 500 rows (Playwright, CPU ×4, `PerformanceObserver` type `event`). Target: the worst interaction under 200 ms.

## 7. Small UX

- [ ] ⌘K / Ctrl+K opens the command palette from anywhere, including from inside an input. `/` opens it when the user is not typing. The hint shows ⌘K or Ctrl K for the user's OS.
- [ ] Scroll position is restored on Back (Next's router does this; check it after adding `pushState` code).
- [ ] Copy buttons switch to "Đã chép" / "Copied" for 2 s, use the clipboard fallback, and report failure with a toast.
- [ ] Dates and numbers use `vi-VN` / `en-US` (`lib/format.ts`). Don't use `en-GB`, and don't use a bare `"vi"` or `"en"`.
- [ ] Truncated or line-clamped dynamic text (titles, names, emails, notes) has a `title` attribute.

## Findings, pass 1 (27/11/2026)

| Page / block | Issue | Fix | Status |
| --- | --- | --- | --- |
| /posts library search | Filtered and wrote the URL on every key (28 history writes for "kafka consumer"). No Esc, and the filter memo was keyed on a new object each render, so it re-filtered on every render | `useSearchField` (220 ms debounce, Enter, Esc, ×), memo on primitive keys | Done: 2 writes (1 push + Next's own replace) |
| /posts library filters | Filter, sort and search changes used `replaceState`, so Back left the library instead of undoing the filter | Filters and sort push. A typing burst pushes once, then replaces | Done (Back: `?q=redis&level=junior` → `?level=junior` → `/posts/`) |
| /vocab terms and phrases | Search and stage only in component state (not shareable, lost on Back). `useDeferredValue` without debounce. Plain "Đang tải…" text. The error said "reload the page" with no retry | `?q=` and `?stage=` in the URL, debounce, memoized rows, skeleton, error with Thử lại (the cache drops the failed promise) | Done: INP max 320 → 40 ms (vi), 368 → 40 ms (en), CPU ×4 |
| /vocab/practice | Stage not in the URL, text-only loading and error | `?stage=` (shared with the other tabs), skeleton, retry | Done |
| /vocab list virtualization | 1,204 rows | Not virtualized. After debounce + `memo` rows + `content-visibility`, the worst interaction is 40 ms at CPU ×4, so windowing (which breaks the A–Z anchors and Ctrl+F) isn't worth it | Measured, won't do |
| /interview hub search | No debounce, no URL, no ×/Esc, no count for screen readers, empty state with no action, nothing shown while the question index loaded | URL `?q=`, `SearchInput`, `aria-live` count, skeleton while the index loads, empty state with "Xoá ô tìm" | Done |
| /interview/[topic] filter | Level filter in local state | `?level=junior\|mid\|senior\|new` | Done |
| Command palette | ⌘K ignored inside inputs. cmdk fuzzy-filtered 1,600 items per key with no diacritic folding. Empty state was "—". No loading row while questions loaded. A failed fetch was cached forever | Own filter (diacritic-insensitive, all words, prefix first, 12 per group, deferred), ⌘K works everywhere, OS-aware hint, loading row, real empty text, retry after a failure | Done |
| Leaderboard | Period and metric not in the URL. The error had no retry. "Load more" failure was an unhandled rejection. The skeleton was one grey box | `?period=&metric=`, row skeleton, Thử lại, toast on load-more failure, empty state links to Review | Done |
| /me/saved | Blank box while loading. A failed question index was cached as `{}` (saved questions silently vanished). Remove had no undo. Filter not in the URL | Skeleton, error + Thử lại, toast with Hoàn tác, `?kind=` | Done |
| Comments | Text-only loading. Delete and load-more failures were swallowed | Comment skeleton, error toasts, success toast on delete, ⌘/Ctrl+Enter to send, spinner on send, `aria-invalid` | Done |
| Code runner panel | Text-only loading. Error said "reload the page" | Skeleton the size of the editor, error with Thử lại, `role=alert/status` on notices | Done |
| /me profile settings | Rendered nothing while loading (layout jump). A load error was swallowed | Skeleton, error + retry, success toast, spinner, `aria-invalid` on username | Done |
| Admin console tabs | Tab not in the URL (reload went back to the first tab) | `?tab=`. Switching tab drops the old tab's filters | Done |
| Admin users and content | Filters not in the URL. Responses could arrive out of order and overwrite newer results. Select changes waited 250 ms. Blank table while loading. Errors had no retry. Row actions could double-fire | URL filters, request sequence guard, immediate selects + debounced search, `TableSkeleton`, `LoadError` + retry, per-row busy state, toasts | Done |
| Admin Pro / alerts / comments lists | "Đang tải…" text, errors without retry, a duplicated `useCursorList` in comments | `ListState` → skeleton + `LoadError` + retry, shared `useCursorList`, toasts on moderation actions | Done |
| Admin settings | Optimistic change never reverted on error. Errors shown in grey. Nothing shown while loading | Revert + toast, skeleton, `aria-disabled` while saving, focus ring | Done |
| Admin invites | Create could double-submit. "Copied" never reset. The link was truncated with no title | Busy guard + spinner, `useCopy`, `title` | Done |
| Copy buttons (share, payment fields, invites) | The payment copy failed silently without the clipboard API, and each had its own timer logic | `useCopy` (fallback + 2 s "Đã chép"), toast when the browser blocks it | Done |
| Dates and numbers | Mixed `en-GB`, bare `"vi"`/`"en"` and `vi-VN` | `vi-VN` / `en-US` everywhere, `lib/format.ts` | Done |
| Toasts | `sonner` installed, but `<Toaster>` was never mounted | Mounted once in the layout, above the mobile tab bar | Done |
| Focus rings | Hand-made links (pager, letter strip, segments) relied on the browser default | Global `:focus-visible` outline in the base layer | Done |
| Truncated text | Titles, names, emails and notes clipped with no way to read them | `title` attributes | Done |
| Avatars | Google avatars without `referrerPolicy` in the user menu and admin (they can 403) | `referrerPolicy="no-referrer"` | Done |
| Interview reader page | Out of scope (rebuilt on `feat/reader-focus`) | Apply this checklist there | Open |
