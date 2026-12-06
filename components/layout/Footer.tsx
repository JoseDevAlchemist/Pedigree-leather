import Link from "next/link";
import { Mail, MapPin, MessageCircle, Phone } from "lucide-react";

import { email as defaultEmail, whatsappMessage } from "@/lib/contact";
import { getShopConfig } from "@/lib/shop-config";
import { brandingUrl, getStorefrontPreferences } from "@/lib/settings-api";
import { BRAND_STATEMENT } from "@/lib/brand";
import { NAV_ITEMS } from "@/lib/navigation";

import { BrandMark, Wordmark } from "@/components/layout/Brand";

/**
 * The site footer.
 *
 * The navbar's leather strap, turned over: the same `.leather-surface` hide,
 * with `.leather-strap-top` rounding the top corners and running the cream
 * stitch along the top edge instead of the bottom. The bar opens the page and
 * the footer closes it, so they are one material at both ends of the scroll.
 *
 * Three columns from `md` up, stacked below it. The middle and right columns are
 * lists of short lines and the left is a logo and a sentence, so a single
 * `md:grid-cols-3` is enough — no sub-column layout is needed at any width.
 *
 * Everything here is a server component. Nothing in a footer needs state: the
 * nav items come from `lib/navigation` and the contact details from
 * `lib/contact`, both of which the floating WhatsApp button also reads, so the
 * phone number in the footer and the number the button texts are the same number
 * by construction rather than by care.
 *
 * Leather is lighter than the old charcoal, most of all at the top where the
 * sheen sits, so every text tint here is set against the lightest patch of the
 * hide rather than its average: see the contrast notes beside each one.
 */

function ColumnHeading({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="font-sans text-[0.6875rem] font-semibold tracking-[0.16em] text-background uppercase">
      {children}
    </h2>
  );
}

/**
 * A run of cream stitching: the same thread as the strap's edge, reused as the
 * divider above the copyright row, so the footer has one stitch motif rather
 * than a stitch plus a second, unrelated rule.
 */
function StitchRule({ className = "" }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`block h-0 w-full border-t-2 border-dashed border-stitch ${className}`}
    />
  );
}

export async function Footer() {
  const [config, settings] = await Promise.all([getShopConfig(), getStorefrontPreferences()]);
  const email = config.email || defaultEmail;
  const addressLines = config.address.split(/\r?\n/);
  const profiles = [
    ["Instagram", config.instagramUrl],
    ["Facebook", settings.facebook_url],
    ["TikTok", settings.tiktok_url],
    ["Social profile", settings.other_social_url],
  ];
  const mapUrl = config.googleMapsUrl && config.googleMapsUrl !== "#" ? config.googleMapsUrl : null;
  const year = new Date().getFullYear();

  return (
    <footer className="leather-surface leather-strap leather-strap-top mt-auto text-background">
      {/* The footer was ~318px tall — about a third of a 900px viewport, which is a
            lot of page for three columns and four links. It is now ~240px. None of
            that came from the type: the logo, headings and links are all the size
            they were, because shrinking text to save space is how a footer starts
            looking like fine print. It came from the padding (`pt-16 pb-8` →
            `pt-9 pb-5`), from folding the WhatsApp button into the contact column so
            it stopped being a row of its own, and from the address going on one
            line above `sm`. The contact column is the tallest of the three and
            therefore sets this height, so it is the one that had to get shorter.

            Mobile stacks the three blocks, which is the one place this is still
            tall — ~580px, because a stacked footer carries three times the
            vertical spacing of a side-by-side one. `gap-8` below `sm` rather than
            a uniform `gap-8` keeps that honest without touching the desktop
            number this trim was actually about. */}
        {/* pt-12 and px-6 clear the stitch, which sits 12px inside the top and
            side edges. */}
        <div className="mx-auto w-full max-w-6xl px-6 pt-12 pb-5 lg:px-10">
          <div className="grid gap-7 sm:grid-cols-2 md:grid-cols-3 md:gap-8">
          {/* Brand */}
          <div>
            <Link prefetch={false}
              href="/"
              className="-m-1 flex w-fit items-center gap-3 rounded-full p-1 transition-transform duration-150 ease-out active:scale-[0.96] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent-ink"
            >
              <BrandMark src={brandingUrl(settings.logo)} />
              <Wordmark name={config.shopName} className="text-xl" />
            </Link>
            <p className="mt-3 max-w-xs text-sm leading-relaxed text-pretty text-background/90">
              {BRAND_STATEMENT}
            </p>
          </div>

          {/* Quick links */}
          <nav aria-label="Footer">
            <ColumnHeading>Shop</ColumnHeading>
            <ul className="mt-3 space-y-0">
              {NAV_ITEMS.map((item) => (
                <li key={item.href}>
                  {item.comingSoon ? (
                    /* Not a link: a shopper who taps "Soon" and lands on an empty
                       page has been told a lie by the nav. */
                    <span className="flex items-center gap-2 py-1 text-sm text-background/65">
                      {item.label}
                      <span className="rounded-full border border-background/20 px-1.5 py-0.5 text-[0.625rem] tracking-wide uppercase">
                        Soon
                      </span>
                    </span>
                  ) : (
                    <Link prefetch={false}
                      href={item.href}
                      className="inline-flex min-h-8 items-center text-sm text-background/90 underline-offset-4 transition-colors duration-200 ease-out hover:text-leather-active hover:underline hover:decoration-accent-ink focus-visible:rounded focus-visible:text-leather-active focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-ink"
                    >
                      {item.label}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </nav>

          {/* Contact */}
          <div>
            <ColumnHeading>Contact</ColumnHeading>
            <ul className="mt-3 space-y-1.5 text-sm">
              <li>
                <a
                  href={`tel:+${config.phone.replace(/\D/g, "")}`}
                  className="group flex items-start gap-2.5 text-background/90 transition-colors duration-200 ease-out hover:text-leather-active focus-visible:rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-ink"
                >
                  <Phone
                    aria-hidden="true"
                    className="mt-0.5 size-4 shrink-0 text-accent-ink"
                  />
                  {config.phone}
                </a>
              </li>
              <li>
                <a
                  href={`mailto:${email}`}
                  className="group flex items-start gap-2.5 break-words text-background/90 transition-colors duration-200 ease-out hover:text-leather-active focus-visible:rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-ink"
                >
                  <Mail
                    aria-hidden="true"
                    className="mt-0.5 size-4 shrink-0 text-accent-ink"
                  />
                  {email}
                </a>
              </li>
              <li className="flex items-start gap-2.5 text-background/90">
                <MapPin
                  aria-hidden="true"
                  className="mt-0.5 size-4 shrink-0 text-accent-ink"
                />
                {/* Comma-joined from `sm` up. The contact column is the tallest
                    of the three and sets the whole footer's height, so the
                    second address line was 20px of the total for no gain — a
                    full column is wide enough for the full address on one line,
                    and it reads as an address rather than as a list. Stacked below
                    `sm`, where one line would wrap anyway. */}
                <div className="flex flex-col gap-1">
                  <span className="hidden sm:inline">
                    {addressLines.join(", ")}
                  </span>
                  <span className="sm:hidden">
                    {addressLines.map((line) => (
                      <span key={line} className="block">
                        {line}
                      </span>
                    ))}
                  </span>
                  {mapUrl && <a
                    href={mapUrl}
                    className="text-sm text-background/90 underline underline-offset-2 hover:text-leather-active transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-ink"
                    aria-label="Get directions to the shop"
                  >
                    Get directions
                  </a>}
                </div>
              </li>
            {/* Last item in the contact column rather than a row of its own. WhatsApp is a
                way to reach the shop, so it belongs with the phone and the email;
                giving it a separate row below all three columns meant it could
                not be trimmed without moving it, and it was most of the extra
                height. */}
              <li>
                <a
                  href={`https://wa.me/${config.whatsapp.replace(/\D/g, "")}?text=${encodeURIComponent(whatsappMessage)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group mt-2 inline-flex min-h-11 items-center gap-2 rounded-md bg-whatsapp px-4 py-1.5 text-sm font-semibold text-charcoal transition-colors duration-200 ease-out hover:brightness-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-ink"
                >
                  <MessageCircle aria-hidden="true" className="size-4" />
                  Chat on WhatsApp
                </a>
              </li>
            </ul>
          </div>
          </div>

          <StitchRule className="mt-6" />

          <div className="mt-3 flex flex-col items-start justify-between gap-2 text-xs text-background/80 sm:flex-row sm:items-center">
          <p>© {year} {settings.business_name || config.shopName}. All rights reserved.</p>
          <nav aria-label="Legal" className="flex flex-wrap items-center gap-3">
            <Link prefetch={false} href="/legal/privacy" className="transition-colors duration-200 ease-out hover:text-leather-active focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-ink">
              Privacy
            </Link>
            <Link prefetch={false} href="/legal/terms" className="transition-colors duration-200 ease-out hover:text-leather-active focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-ink">
              Terms
            </Link>
            <Link prefetch={false} href="/legal/returns" className="transition-colors duration-200 ease-out hover:text-leather-active focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-ink">
              Returns
            </Link>
          </nav>
          {profiles.some(([, href]) => !!href) && (
            <nav aria-label="Social profiles" className="flex flex-wrap gap-3">
              {profiles.map(([label, href]) => href && <a key={label} href={href} className="underline underline-offset-2 hover:text-leather-active focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-ink">{label}</a>)}
            </nav>
          )}
          {/* Editable credit line. Kept as literal text rather than pulled from a
              config object: it is prose, it changes when someone decides to
              change it, and there is exactly one of them. */}
        </div>
      </div>
    </footer>
  );
}