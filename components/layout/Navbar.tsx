"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Menu, MessageCircle, Search, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { type FormEvent, useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

import { NAV_ITEMS } from "@/lib/navigation";
import type { Category } from "@/lib/types";

import { CartIcon } from "@/components/cart/CartIcon";
import { BrandMark, Wordmark } from "@/components/layout/Brand";

/** Gold stitch sliding between links is the one piece of motion in the bar. */
const STITCH_SPRING = { type: "spring", duration: 0.35, bounce: 0 } as const;

type NavbarProps = {
  brandName?: string;
  logoUrl?: string;
  populatedSubcategories?: readonly Category[];
  parentCategories?: readonly Category[];
};

const subscribeToHydration = () => () => {};

function isActive(href: string, pathname: string | null): boolean {
  if (pathname === null) return false;
  return href === "/" ? pathname === href : pathname.startsWith(href);
}

export function Navbar({ populatedSubcategories, parentCategories, brandName, logoUrl }: NavbarProps = {}) {
  const pathname = usePathname();
  // A prerendered route can have a different pathname before browser hydration.
  const activePathname = useSyncExternalStore(subscribeToHydration, () => pathname, () => null);
  const router = useRouter();
  const reduceMotion = useReducedMotion();

  const [isScrolled, setIsScrolled] = useState(false);

  /* Search is an inline form on desktop and a full-screen overlay on mobile.
     One open state drives both; only the matching layout renders at each width. */
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [searchValue, setSearchValue] = useState("");
  const desktopSearchRef = useRef<HTMLInputElement>(null);
  const mobileSearchRef = useRef<HTMLInputElement>(null);
  const searchPanelRef = useRef<HTMLDivElement>(null);
  const searchToggleRef = useRef<HTMLButtonElement>(null);
  const hadSearchOpen = useRef(false);

  /* The drawer is open for the route it was opened on. Deriving it from the
     pathname (instead of resetting state in an effect) closes it on every
     navigation, including browser back/forward. */
  const [openedAtPath, setOpenedAtPath] = useState<string | null>(null);
  const isOpen = openedAtPath === pathname;

  const toggleRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  /* Desktop dropdown state: which category slug is expanded. */
  const [openDropdown, setOpenDropdown] = useState<string | null>(null);

  const links = NAV_ITEMS.map((item) => {
    const parent = parentCategories?.find((category) => item.href === `/category/${category.slug}`);
    return {
      ...item,
      key: item.href,
      children: parent ? populatedSubcategories?.filter((category) => category.parentId === parent.id) ?? [] : [],
    };
  });

  /* Bar picks up a shadow once the page has scrolled off the top. */
  useEffect(() => {
    const onScroll = () => setIsScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  /* Growing past md hides the drawer, so release the scroll lock. */
  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 768px)");
    const onChange = (event: MediaQueryListEvent) => {
      if (event.matches) setOpenedAtPath(null);
    };
    desktop.addEventListener("change", onChange);
    return () => desktop.removeEventListener("change", onChange);
  }, []);

  /* While the drawer is open: lock the page behind it, move focus into it,
     keep Tab inside it, and close on Escape. */
  useEffect(() => {
    if (!isOpen) return;

    const { body } = document;
    const previousOverflow = body.style.overflow;
    const previousPaddingRight = body.style.paddingRight;
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;

    body.style.overflow = "hidden";
    if (scrollbarWidth > 0) body.style.paddingRight = `${scrollbarWidth}px`;

    closeRef.current?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpenedAtPath(null);
        toggleRef.current?.focus();
        return;
      }

      if (event.key !== "Tab") return;

      const focusables = panelRef.current?.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled])',
      );
      if (!focusables || focusables.length === 0) return;

      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement;

      if (event.shiftKey && active === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      body.style.overflow = previousOverflow;
      body.style.paddingRight = previousPaddingRight;
    };
  }, [isOpen]);

  const closeDrawer = useCallback(() => {
    setOpenedAtPath(null);
    toggleRef.current?.focus();
  }, []);

  const closeSearch = useCallback(() => {
    setIsSearchOpen(false);
    setSearchValue("");
  }, []);

  const openSearch = () => {
    setSearchValue("");
    setIsSearchOpen(true);
  };

  const submitSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const term = searchValue.trim();
    if (!term) return;

    setIsSearchOpen(false);
    setSearchValue("");
    router.push(`/search?q=${encodeURIComponent(term)}`);
  };

  /* Put the caret in the input that is visible at the current breakpoint. The
     desktop form and the mobile overlay are both mounted; only one is shown. */
  useEffect(() => {
    if (!isSearchOpen) return;

    const frame = window.requestAnimationFrame(() => {
      const desktop = window.matchMedia("(min-width: 768px)").matches;
      (desktop ? desktopSearchRef.current : mobileSearchRef.current)?.focus();
    });

    return () => window.cancelAnimationFrame(frame);
  }, [isSearchOpen]);

  /* The mobile overlay is modal: lock the page behind it and trap focus. The
     desktop form is inline, so neither applies there. Escape closes both. */
  useEffect(() => {
    if (!isSearchOpen) return;

    const desktop = window.matchMedia("(min-width: 768px)");
    const { body } = document;
    const previousOverflow = body.style.overflow;
    const previousPaddingRight = body.style.paddingRight;

    const syncScrollLock = () => {
      if (desktop.matches) {
        body.style.overflow = previousOverflow;
        body.style.paddingRight = previousPaddingRight;
        return;
      }

      const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;
      body.style.overflow = "hidden";
      if (scrollbarWidth > 0) body.style.paddingRight = `${scrollbarWidth}px`;
    };

    syncScrollLock();
    desktop.addEventListener("change", syncScrollLock);

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeSearch();
        return;
      }

      if (event.key !== "Tab" || desktop.matches) return;

      const focusables = searchPanelRef.current?.querySelectorAll<HTMLElement>(
        'input, button:not([disabled])',
      );
      if (!focusables || focusables.length === 0) return;

      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement;

      if (event.shiftKey && active === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown);

    return () => {
      desktop.removeEventListener("change", syncScrollLock);
      document.removeEventListener("keydown", onKeyDown);
      body.style.overflow = previousOverflow;
      body.style.paddingRight = previousPaddingRight;
    };
  }, [closeSearch, isSearchOpen]);

  /* Closing returns focus to the trigger that opened search. */
  useEffect(() => {
    if (hadSearchOpen.current && !isSearchOpen) {
      searchToggleRef.current?.focus({ preventScroll: true });
    }
    hadSearchOpen.current = isSearchOpen;
  }, [isSearchOpen]);

  return (
    <>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-4 focus:z-60 focus:rounded-full focus:bg-accent focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-primary"
      >
        Skip to content
      </a>

      <header className="leather-surface leather-strap sticky top-0 z-50">
        {/* pb-3 keeps the row centred inside the stitch, which runs 12px
            above the strap's bottom edge. */}
        <div
          className={`mx-auto flex max-w-6xl items-center justify-between gap-2 px-6 pb-3 transition-[height] duration-200 ease-out motion-reduce:transition-none sm:gap-3 lg:px-10 ${
            isScrolled ? "h-16 md:h-22" : "h-20 md:h-28"
          }`}
        >
          <Link
            href="/"
            prefetch={false}
            className="-m-1 flex min-w-0 items-center rounded-full p-1 transition-transform duration-150 ease-out active:scale-[0.96] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent-ink"
          >
            {/* Scaled rather than resized on scroll, so the mark keeps one set
                of size classes and clears the stitch in the shorter bar. With
                reduced motion it still shrinks (or it would cross the stitch),
                but in one step, never animated. */}
            <span
              className={`flex min-w-0 origin-left items-center gap-3 transition-transform duration-200 ease-out motion-reduce:transition-none md:gap-4 ${
                isScrolled ? "scale-85" : "scale-100"
              }`}
            >
              <BrandMark priority size="lg" src={logoUrl} />
              {/* The open desktop search field needs the wordmark's width, or
                  the nav wraps onto a second row (measured at 1024–1440). The
                  round mark stays, so the brand never leaves the bar. */}
              <span
                aria-hidden="true"
                className={`hidden h-10 w-px shrink-0 bg-background/45 lg:h-12 ${isSearchOpen ? "sm:block md:hidden" : "sm:block"}`}
              />
              <Wordmark
                name={brandName}
                className={`truncate text-xl leading-tight text-shadow-leather sm:text-2xl md:text-xl lg:text-[2rem] ${isSearchOpen ? "md:hidden" : ""}`}
              />
            </span>
          </Link>

          {/* Desktop navigation */}
          <nav aria-label="Main" className="hidden min-w-0 md:block">
            <ul className="flex flex-wrap items-center gap-x-1 lg:gap-x-2">
              {links.map((item) => {
                const active = isActive(item.href, activePathname);
                const hasChildren = item.children && item.children.length > 0;
                const isOpenDropdown = openDropdown === item.key;

                if (hasChildren) {
                  return (
                    <li
                      key={item.key}
                      className="relative group"
                      onMouseEnter={() => setOpenDropdown(item.key)}
                      onMouseLeave={() => setOpenDropdown(null)}
                      onFocus={() => setOpenDropdown(item.key)}
                      onBlur={(event) => {
                        const next = event.relatedTarget;
                        if (!(next instanceof Node) || !event.currentTarget.contains(next)) {
                          setOpenDropdown(null);
                        }
                      }}
                    >
                      <Link
                        href={item.href}
                        aria-current={active ? "page" : undefined}
                        aria-expanded={isOpenDropdown}
                        aria-haspopup="true"
                        className={`relative block rounded-md px-1.5 py-2 font-serif text-lg leading-none text-shadow-leather transition-colors duration-150 ease-out focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent-ink lg:px-3 lg:text-xl xl:px-4 ${
                          active
                            ? "font-bold text-leather-active"
                            : "font-medium text-background hover:bg-primary-deep/35 hover:text-accent-ink"
                        }`}
                      >
                        {item.label}
                      </Link>
                      {isOpenDropdown && (
                        <div className="absolute top-full left-0 z-50 pt-2">
                          {/* Cream card stitched onto the strap: warm border, lifted
                              shadow, gold-tinted hover with a gold edge. z-50 sits
                              inside the header's stacking context, so the card
                              paints over the stitch and spills past the rounded
                              corners instead of being clipped by them. */}
                          <div className="w-52 overflow-hidden rounded-xl border border-border bg-card py-1.5 shadow-card-lift">
                            <ul>
                              {item.children.map((child) => {
                                const childActive = isActive(`/category/${child.slug}`, activePathname);
                                return (
                                  <li key={child.id}>
                                    <Link
                                      href={`/category/${child.slug}`}
                                      aria-current={childActive ? "page" : undefined}
                                      className={`block border-l-2 px-4 py-2 text-sm transition-colors duration-150 ease-out hover:border-accent hover:bg-accent/15 hover:text-primary-deep focus-visible:border-accent focus-visible:bg-accent/15 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary ${childActive ? "border-accent font-semibold text-primary-deep" : "border-transparent text-foreground"}`}
                                    >
                                      {child.name}
                                    </Link>
                                  </li>
                                );
                              })}
                            </ul>
                          </div>
                        </div>
                      )}
                    </li>
                  );
                }

                return (
                  <li key={item.key}>
                    <Link
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      className={`relative block rounded-md px-1.5 py-2 font-serif text-lg leading-none text-shadow-leather transition-colors duration-150 ease-out focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent-ink lg:px-3 lg:text-xl xl:px-4 ${
                        active
                          ? "font-bold text-leather-active"
                          : "font-medium text-background hover:bg-primary-deep/35 hover:text-accent-ink"
                      }`}
                    >
                      {item.label}
                      {active && !hasChildren ? (
                        <motion.span
                          layoutId="nav-stitch"
                          aria-hidden="true"
                          className="absolute inset-x-1.5 -bottom-1 h-0.75 rounded-full bg-accent lg:inset-x-3 xl:inset-x-4"
                          transition={STITCH_SPRING}
                        />
                      ) : null}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>

          {/* Actions. Cart, search and the menu trigger fit on a phone; the
              contact shortcut joins them from `sm` up. Contact is still in the
              drawer, so nothing is lost on the smallest screens. */}
          <div className="flex items-center gap-0.5 sm:gap-1">
            {/* Search: an expanding field on desktop, a full-screen overlay on
                mobile. The trigger disappears while the field is open so the
                two never compete for the same space. */}
            {isSearchOpen ? (
              <form
                onSubmit={submitSearch}
                role="search"
                className="hidden min-w-0 items-center md:flex"
              >
                {/* Darkened rather than lightened: a pale wash over the hide would cut
                    the placeholder's contrast, a dark one raises it (5.3:1). */}
                <div className="flex h-10 min-w-0 items-center gap-2 rounded-md border border-background/35 bg-primary-deep/45 pl-3 transition-colors duration-150 ease-out focus-within:border-transparent focus-within:ring-2 focus-within:ring-accent-ink">
                  <Search
                    size={16}
                    strokeWidth={2}
                    className="shrink-0 text-background/80"
                    aria-hidden="true"
                  />
                  <input
                    ref={desktopSearchRef}
                    type="search"
                    name="q"
                    value={searchValue}
                    onChange={(event) => setSearchValue(event.target.value)}
                    placeholder="Search products, colours…"
                    aria-label="Search products"
                    autoComplete="off"
                    className="w-36 min-w-0 bg-transparent text-sm text-background placeholder:text-background/75 focus:outline-none lg:w-44 xl:w-52"
                  />
                  <button
                    type="button"
                    onClick={closeSearch}
                    aria-label="Close search"
                    className="flex size-8 shrink-0 items-center justify-center rounded-full text-background/80 transition-colors duration-150 ease-out hover:bg-primary-deep/35 hover:text-accent-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-ink"
                  >
                    <X size={15} strokeWidth={2} aria-hidden="true" />
                  </button>
                </div>
              </form>
            ) : (
              <button
                ref={searchToggleRef}
                type="button"
                onClick={openSearch}
                aria-expanded={isSearchOpen}
                aria-label="Search"
                className="flex size-11 shrink-0 items-center justify-center rounded-full text-background transition-colors duration-150 ease-out hover:bg-primary-deep/35 hover:text-accent-ink active:scale-[0.96] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-ink"
              >
                <Search size={22} strokeWidth={2} aria-hidden="true" className="drop-shadow-leather" />
              </button>
            )}

            <CartIcon />

            <Link
              href="/contact"
              prefetch={false}
              aria-label="Contact us"
              className="hidden size-11 shrink-0 items-center justify-center rounded-full text-background transition-colors duration-150 ease-out hover:bg-primary-deep/35 hover:text-accent-ink active:scale-[0.96] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-ink sm:flex"
            >
              <MessageCircle size={22} strokeWidth={2} aria-hidden="true" className="drop-shadow-leather" />
            </Link>

            {/* Mobile trigger */}
            <button
              ref={toggleRef}
              type="button"
              onClick={() => setOpenedAtPath(pathname)}
              aria-expanded={isOpen}
              aria-controls="mobile-menu"
              aria-label="Open menu"
              className="-mr-1 flex size-11 items-center justify-center rounded-full text-background transition-colors duration-150 ease-out hover:bg-primary-deep/35 hover:text-accent-ink active:scale-[0.96] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-ink md:hidden"
            >
              <Menu size={24} strokeWidth={2} aria-hidden="true" className="drop-shadow-leather" />
            </button>
          </div>
        </div>
      </header>

      {/* Mobile search overlay */}
      <AnimatePresence>
        {isSearchOpen ? (
          <motion.div
            key="mobile-search"
            ref={searchPanelRef}
            id="mobile-search"
            role="dialog"
            aria-modal="true"
            aria-label="Search"
            className="fixed inset-0 z-[60] flex flex-col bg-background md:hidden"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduceMotion ? 0.01 : 0.18, ease: "easeOut" }}
          >
            <div className="flex h-16 shrink-0 items-center gap-2 border-b border-border px-4">
              <Search
                size={20}
                strokeWidth={2}
                className="shrink-0 text-muted"
                aria-hidden="true"
              />
              <form onSubmit={submitSearch} role="search" className="min-w-0 flex-1">
                <input
                  ref={mobileSearchRef}
                  type="search"
                  name="q"
                  value={searchValue}
                  onChange={(event) => setSearchValue(event.target.value)}
                  placeholder="Search products, colours, categories…"
                  aria-label="Search products"
                  autoComplete="off"
                  className="h-12 w-full bg-transparent text-base text-foreground placeholder:text-muted focus:outline-none"
                />
              </form>
              <button
                type="button"
                onClick={closeSearch}
                aria-label="Close search"
                className="-mr-2 flex size-11 shrink-0 items-center justify-center rounded-full text-foreground transition-colors duration-150 ease-out hover:bg-foreground/5 active:scale-[0.96] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <X size={22} strokeWidth={2} aria-hidden="true" />
              </button>
            </div>

            <p className="px-5 py-4 text-sm text-muted">
              Search by product, category, or colour. Press Enter to see results.
            </p>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {/* Mobile drawer */}
      <AnimatePresence>
        {isOpen ? (
          <div key="mobile-menu" className="fixed inset-0 z-50 md:hidden">
            <motion.div
              aria-hidden="true"
              onClick={closeDrawer}
              className="absolute inset-0 bg-charcoal/50"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2, ease: "easeOut" }}
            />

            <motion.div
              ref={panelRef}
              id="mobile-menu"
              role="dialog"
              aria-modal="true"
              aria-label="Menu"
              className="absolute inset-y-0 right-0 flex w-[min(20rem,85vw)] flex-col leather-surface shadow-panel"
              initial={reduceMotion ? { opacity: 0 } : { x: "100%" }}
              animate={reduceMotion ? { opacity: 1 } : { x: 0 }}
              exit={
                reduceMotion
                  ? { opacity: 0, transition: { duration: 0.15 } }
                  : { x: "100%", transition: { duration: 0.22, ease: "easeOut" } }
              }
              transition={{ type: "spring", duration: 0.4, bounce: 0 }}
            >
              <div className="flex h-16 shrink-0 items-center justify-between gap-3 px-5">
                <span className="flex items-center gap-3">
                  <BrandMark src={logoUrl} />
                  <Wordmark name={brandName} className="text-lg" />
                </span>
                <button
                  ref={closeRef}
                  type="button"
                  onClick={closeDrawer}
                  aria-label="Close menu"
                  className="-mr-2 flex size-11 items-center justify-center rounded-full text-background transition-colors duration-150 ease-out hover:bg-primary-deep/35 hover:text-accent-ink active:scale-[0.96] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-ink"
                >
                  <X size={22} strokeWidth={2} aria-hidden="true" />
                </button>
              </div>

              <nav aria-label="Mobile" className="flex-1 overflow-y-auto px-3 py-2">
                <ul className="flex flex-col gap-1">
                  {links.map((item) => {
                    const active = isActive(item.href, activePathname);
                    const hasChildren = item.children && item.children.length > 0;

                    if (hasChildren) {
                      return (
                        <li key={item.key} className="relative">
                          <Link
                            href={item.href}
                            onClick={() => setOpenedAtPath(null)}
                            aria-current={active ? "page" : undefined}
                            className={`relative flex min-h-12 items-center px-3 text-base transition-colors duration-150 ease-out hover:bg-primary-deep/35 hover:text-accent-ink focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent-ink ${
                              active ? "text-background" : "text-background/90"
                            }`}
                          >
                            {item.label}
                            {active ? (
                              <span
                                aria-hidden="true"
                                className="stitch absolute right-3 bottom-3 left-3 h-px text-accent"
                              />
                            ) : null}
                          </Link>
                          <ul className="mt-1 pl-4 border-l border-background/20">
                            {item.children.map((child) => {
                              const childActive = isActive(`/category/${child.slug}`, activePathname);
                              return (
                                <li key={child.id}>
                                  <Link
                                    href={`/category/${child.slug}`}
                                    onClick={() => setOpenedAtPath(null)}
                                    aria-current={childActive ? "page" : undefined}
                                    className={`block rounded-md px-3 py-2 text-sm transition-colors duration-150 ease-out hover:bg-primary-deep/35 hover:text-accent-ink focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent-ink ${
                                      childActive ? "font-semibold text-leather-active" : "text-background/90"
                                    }`}
                                  >
                                    {child.name}
                                  </Link>
                                </li>
                              );
                            })}
                          </ul>
                        </li>
                      );
                    }

                    return (
                      <li key={item.key}>
                        <Link
                          href={item.href}
                          onClick={() => setOpenedAtPath(null)}
                          aria-current={active ? "page" : undefined}
                          className={`relative flex min-h-12 items-center px-3 text-base transition-colors duration-150 ease-out hover:bg-primary-deep/35 hover:text-accent-ink focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent-ink ${
                            active ? "text-background" : "text-background/90"
                          }`}
                        >
                          {item.label}
                          {active ? (
                            <span
                              aria-hidden="true"
                              className="stitch absolute right-3 bottom-3 left-3 h-px text-accent"
                            />
                          ) : null}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </nav>

              <p className="shrink-0 px-6 py-6 text-sm text-background/75">
                Luxury bags, made in Nairobi.
              </p>
            </motion.div>
          </div>
        ) : null}
      </AnimatePresence>
    </>
  );
}
