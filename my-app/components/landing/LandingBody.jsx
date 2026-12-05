'use client'

import Link from 'next/link'
import {
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
} from 'lucide-react'
import LandingFaq from '@/components/landing/LandingFaq'
import LandingEvents from '@/components/landing/LandingEvents'
import { FeatureMock } from '@/components/landing/LandingMocks'
import StatusBadge from '@/components/StatusBadge'
import { useLanguage } from '@/components/LanguageContext'
import { usePermissions } from '@/lib/permissions'
import { AUDIENCES, FAQ_CATEGORIES, FEATURES, PAINS, REASSURANCE, STATUS_JOURNEY, STEPS } from '@/lib/landing-content'

/**
 * The landing page body. A client component so every marketing string can run
 * through t(...). `device` is the streamed, server-rendered hero phone mock
 * from components/landing/LandingHeroDevice, placed in the hero's right column.
 */
export default function LandingBody({ device }) {
  const { t } = useLanguage()
  const { isAdmin } = usePermissions()

  return (
    <>
      {/* 1. The hero: a split panel with the primary actions on the left and the
          live record on the right, the composition of the reference CTA. */}
      <section className="hero">
        <div className="landing-container">
          <div className="hero-panel">
            <div className="hero-grid">
              <div className="hero-copy hero-rise hero-rise-1">
                <h1 className="display-xl">
                  {t('Report a local problem.')}{' '}
                  <span className="text-primary">{t("Follow it until it's fixed.")}</span>
                </h1>

                <p className="hero-lede">
                  {t(
                    'In about two minutes you can put a pothole, a blocked drain or a dark streetlight on a public map. Browsing is free and needs no account, and the report keeps its status in the open until it is fixed.'
                  )}
                </p>

                <div className="hero-actions">
                  {!isAdmin ? (
                    <Link href="/reports/new" className="btn-pill btn-pill-primary">
                      {t('Report an issue')}
                      <span className="btn-pill-badge">
                        <ArrowUpRight className="h-4 w-4" strokeWidth={2.6} aria-hidden="true" />
                      </span>
                    </Link>
                  ) : null}
                  <Link href="/map" className="btn-pill btn-pill-ghost">
                    {t('Open the map')}
                    <span className="btn-pill-badge">
                      <ArrowUpRight className="h-4 w-4" strokeWidth={2.6} aria-hidden="true" />
                    </span>
                  </Link>
                </div>

                {/* Text links to the other public surfaces, so nothing on the
                    hero is a dead end. */}
                <div className="hero-quicklinks">
                  <Link href="/reports" className="hero-quicklink">
                    {t('Browse reports')}
                    <ArrowRight className="h-3.5 w-3.5" strokeWidth={2.4} aria-hidden="true" />
                  </Link>
                  <Link href="/events" className="hero-quicklink">
                    {t('Community events')}
                    <ArrowRight className="h-3.5 w-3.5" strokeWidth={2.4} aria-hidden="true" />
                  </Link>
                  {!isAdmin ? (
                    <Link href="/events/new" className="hero-quicklink">
                      {t('Organise an event')}
                      <ArrowRight className="h-3.5 w-3.5" strokeWidth={2.4} aria-hidden="true" />
                    </Link>
                  ) : null}
                </div>

                <ul className="hero-reassurance">
                  {REASSURANCE.map(({ icon: Icon, label }) => (
                    <li key={label} className="flex items-center gap-2 text-xs font-medium text-muted">
                      <Icon className="h-4 w-4 shrink-0 text-muted" strokeWidth={2.2} aria-hidden="true" />
                      {t(label)}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="hero-device-col">{device}</div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. The real cost — the cards drift left on their own */}
      <section data-reveal className="landing-section bg-surface">
        <div className="landing-container">
          <p className="eyebrow">{t('The cost of waiting')}</p>
          <h2 className="display mt-5 max-w-3xl">{t('Problems get noticed, then forgotten.')}</h2>
          <p className="mt-4 max-w-2xl text-sm leading-relaxed text-muted sm:text-base">
            {t(
              'Everyone can see the broken streetlight, the blocked drain, the crater in the road. Knowing about it was never the hard part — keeping it visible until it is fixed is.'
            )}
          </p>
        </div>

        {/* Full-bleed strip: the track holds the set twice, so one loop is seamless.
            The copy is aria-hidden — a screen reader hears each card once. */}
        <div className="marquee">
          <ul className="marquee-track">
            {[0, 1].map((copy) =>
              PAINS.map(({ icon: Icon, text }) => (
                <li
                  key={`${copy}-${text}`}
                  aria-hidden={copy === 1 ? 'true' : undefined}
                  className="marquee-card"
                >
                  <span className="marquee-card-icon" aria-hidden="true">
                    <Icon className="h-5 w-5" strokeWidth={2.1} />
                  </span>
                  <p className="text-sm font-medium leading-relaxed text-ink">{t(text)}</p>
                </li>
              ))
            )}
          </ul>
        </div>

        <div className="landing-container">
          <p className="mt-10 flex items-start gap-3 text-lg font-semibold leading-snug text-ink sm:text-xl">
            <span className="mt-2.5 h-2 w-8 shrink-0 rounded-full bg-accent" aria-hidden="true" />
            {t('The longer it waits, the more it costs the neighbourhood.')}
          </p>
        </div>
      </section>

      {/* 3. A better way */}
      <section data-reveal className="landing-section bg-white">
        <div className="landing-container">
          <p className="eyebrow">{t('What you get')}</p>
          <h2 className="display mt-5 max-w-3xl">
            {t('One public record instead of scattered complaints.')}
          </h2>
          <p className="mt-4 max-w-2xl text-sm leading-relaxed text-muted sm:text-base">
            {t(
              'Sajha Pahal turns scattered complaints into one public, trackable record that anyone can check, verify and follow.'
            )}
          </p>

          <div className="bento stagger mt-12">
            {FEATURES.map(({ icon: Icon, title, text, mock }, index) => {
              // The two illustration-led cards take the wide slots, so the six
              // fill three tidy rows of a 3-column grid.
              const wide = index === 1 || index === 2
              return (
                <article key={title} className={`bento-card ${wide ? 'bento-wide' : ''}`}>
                  <h3 className="flex items-center gap-3 text-base font-semibold text-ink">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-ink/5 text-ink">
                      <Icon className="h-5 w-5" strokeWidth={2.1} aria-hidden="true" />
                    </span>
                    {t(title)}
                  </h3>
                  <p className="text-sm leading-relaxed text-muted">{t(text)}</p>
                  <div className="mt-auto pt-2">
                    <FeatureMock kind={mock} t={t} />
                  </div>
                </article>
              )
            })}
          </div>
        </div>
      </section>

      {/* 4. The five-step journey, drawn with the real status badges */}
      <section data-reveal className="landing-section bg-surface">
        <div className="landing-container">
          <p className="eyebrow">{t('How a report moves')}</p>
          <h2 className="display mt-5 max-w-3xl">{t('Five steps, each one written down.')}</h2>
          <p className="mt-4 max-w-2xl text-sm leading-relaxed text-muted sm:text-base">
            {t(
              'Status is not a label on a wall. Every move is stamped with a date, and a report that cannot be fixed always carries a reason.'
            )}
          </p>

          <ol className="stagger mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-5">
            {STATUS_JOURNEY.map(({ status, text }, index) => (
              <li key={status} className="card card-hover flex flex-col gap-3 p-[clamp(16px,2vw,24px)]">
                <span className="text-xs font-bold text-muted">{String(index + 1).padStart(2, '0')}</span>
                <StatusBadge status={status} />
                <p className="text-sm leading-relaxed text-muted">{t(text)}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* 5. Community events, from the same driver as the Events page */}
      <LandingEvents />

      {/* 6. Three steps */}
      <section id="how-it-works" data-reveal className="landing-section bg-surface">
        <div className="landing-container">
          <p className="eyebrow">{t('How it works')}</p>
          <h2 className="display mt-5 max-w-3xl">{t('Three steps, and the record is public.')}</h2>
          <p className="mt-4 max-w-2xl text-sm leading-relaxed text-muted sm:text-base">
            {t(
              'From spotting something to watching it close — no forms to print and no office to visit.'
            )}
          </p>

          <ol className="stagger mt-12 grid gap-6 md:grid-cols-3 md:gap-7">
            {STEPS.map(({ icon: Icon, title, text }, index) => (
              <li key={title} className="step-card">
                <div className="flex items-center justify-between gap-3">
                  <span className="step-number">{index + 1}</span>
                  <Icon className="h-5 w-5 text-primary" strokeWidth={2.2} aria-hidden="true" />
                </div>
                <h3 className="mt-6 text-base font-semibold text-ink">{t(title)}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">{t(text)}</p>
              </li>
            ))}
          </ol>

          <p className="mt-10 flex items-start gap-3 text-sm font-medium leading-relaxed text-text">
            <BadgeCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" strokeWidth={2.2} aria-hidden="true" />
            {t(
              'No fees. No long forms. A report is public from the moment you submit it, so it cannot disappear into a private file. Still deciding? The answers are just below.'
            )}
          </p>
        </div>
      </section>

      {/* 7. Who it is for */}
      <section data-reveal className="landing-section bg-white">
        <div className="landing-container">
          <p className="eyebrow">{t('Who it is for')}</p>
          <h2 className="display mt-5 max-w-3xl">{t('One public record, three ways to use it.')}</h2>

          <div className="stagger mt-12 grid gap-5 md:grid-cols-3">
            {AUDIENCES.map(({ icon: Icon, title, text }) => (
              <article key={title} className="card card-hover flex flex-col gap-3 p-[clamp(16px,2vw,24px)]">
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-ink/5 text-ink">
                  <Icon className="h-5 w-5" strokeWidth={2.1} aria-hidden="true" />
                </span>
                <h3 className="text-base font-semibold text-ink">{t(title)}</h3>
                <p className="text-sm leading-relaxed text-muted">{t(text)}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* 8. FAQ — centred header, category tabs, single-open accordion */}
      <section id="faq" data-reveal className="landing-section bg-surface">
        <div className="landing-container">
          <div className="mx-auto mb-10 max-w-xl text-center md:mb-12">
            <h2 className="display">{t('Straight answers, before you report.')}</h2>
            <p className="mx-auto mt-4 max-w-[52ch] text-sm leading-relaxed text-muted sm:text-base">
              {t(
                'Sajha Pahal is a public record, not a repair crew. Here is exactly what it does, and who does the digging.'
              )}
            </p>
          </div>

          <LandingFaq
            categories={FAQ_CATEGORIES.map((category) => ({
              id: category.id,
              label: t(category.label),
              icon: category.icon,
              items: category.items.map((item) => ({
                question: t(item.question),
                answer: t(item.answer),
              })),
            }))}
            actions={[
              { href: '/reports', label: t('Browse reports') },
              { href: '/map', label: t('Open the live map') },
              { href: '/events', label: t('Browse events') },
            ]}
          />
        </div>
      </section>

      {/* 9. Final call */}
      <section data-reveal className="landing-section pt-0">
        <div className="landing-container">
          <div className="cta-panel">
            <div className="relative flex flex-col gap-9 lg:flex-row lg:items-end lg:justify-between lg:gap-16">
              <div className="max-w-2xl">
                <p className="eyebrow eyebrow-invert">{t('Start today')}</p>
                <h2 className="display-xl display-invert mt-5">
                  {t("Your street won't fix itself. Report it today.")}
                </h2>
                <p className="mt-5 max-w-[52ch] text-sm leading-relaxed text-white/70 sm:text-base">
                  {t(
                    'Free, about two minutes, and nothing is published until you choose to submit. Reading what neighbours have already reported needs no account at all.'
                  )}
                </p>
              </div>

              <div className="flex shrink-0 flex-col items-start gap-4 lg:items-end">
                {!isAdmin ? (
                  <Link href="/reports/new" className="btn-pill btn-pill-primary">
                    {t('Report an issue')}
                    <span className="btn-pill-badge">
                      <ArrowUpRight className="h-4 w-4" strokeWidth={2.6} aria-hidden="true" />
                    </span>
                  </Link>
                ) : null}
                <Link
                  href="/map"
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-white/75 underline decoration-white/30 underline-offset-4 transition-colors duration-150 hover:text-white"
                >
                  {t('Browse the map')}
                  <ArrowRight className="h-4 w-4" strokeWidth={2.4} aria-hidden="true" />
                </Link>
                <Link
                  href="/events"
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-white/75 underline decoration-white/30 underline-offset-4 transition-colors duration-150 hover:text-white"
                >
                  {t('Browse events')}
                  <ArrowRight className="h-4 w-4" strokeWidth={2.4} aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  )
}
