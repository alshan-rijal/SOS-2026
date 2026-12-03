'use client'

import { useState } from 'react'
import Link from 'next/link'
import { ArrowRight, Minus, Plus } from 'lucide-react'

/**
 * FAQ with the tabbed-category + accordion layout of the FAQ reference: a pill
 * row of categories over a single-open accordion whose trigger swaps a plus for
 * a minus. Ported onto the app palette (ink tabs, coral accent) with no extra
 * dependency — the interaction is plain buttons with aria-expanded/controls, so
 * it stays keyboard operable.
 *
 * `categories` are already translated: `{ id, label, icon, items:[{question, answer}] }`.
 * `actions` are optional working links shown under the list.
 */
export default function LandingFaq({ categories, actions = [] }) {
  const [activeCategory, setActiveCategory] = useState(categories[0]?.id ?? '')
  const [openIndex, setOpenIndex] = useState(0)

  const current = categories.find((category) => category.id === activeCategory)
  const items = current?.items ?? []

  function selectCategory(id) {
    setActiveCategory(id)
    // A fresh category opens on its first question, like the reference.
    setOpenIndex(0)
  }

  return (
    <div className="w-full">
      <div className="flex justify-center">
        <div
          role="tablist"
          className="flex w-fit max-w-full flex-wrap items-center justify-center gap-1.5 rounded-full bg-ink/5 p-1.5"
        >
          {categories.map(({ id, label, icon: Icon }) => {
            const isActive = activeCategory === id
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => selectCategory(id)}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-2 text-sm font-medium transition-colors duration-200 ${
                  isActive ? 'bg-ink text-white shadow-sm' : 'text-ink/60 hover:bg-white hover:text-ink'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" strokeWidth={2.2} aria-hidden="true" />
                {label}
              </button>
            )
          })}
        </div>
      </div>

      <div className="mx-auto mt-8 w-full max-w-2xl">
        {items.length === 0 ? (
          <p className="py-10 text-center text-sm text-ink/55">No questions here yet.</p>
        ) : (
          <ul className="flex flex-col gap-2.5">
            {items.map((item, index) => {
              const isOpen = openIndex === index
              const questionId = `faq-${activeCategory}-${index}`
              const answerId = `faq-${activeCategory}-${index}-answer`
              return (
                <li
                  key={item.question}
                  className={`overflow-hidden rounded-xl border transition-all duration-300 ${
                    isOpen ? 'border-ink/15 bg-white shadow-sm' : 'border-ink/10 bg-white/60 hover:bg-ink/5'
                  }`}
                >
                  <h3>
                    <button
                      type="button"
                      id={questionId}
                      aria-expanded={isOpen}
                      aria-controls={answerId}
                      onClick={() => setOpenIndex(isOpen ? -1 : index)}
                      className="group flex w-full items-center justify-between gap-4 px-5 py-3.5 text-left"
                    >
                      <span
                        className={`text-sm font-medium leading-snug transition-colors duration-200 md:text-base ${
                          isOpen ? 'text-ink' : 'text-ink/70 group-hover:text-ink'
                        }`}
                      >
                        {item.question}
                      </span>
                      <span
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full transition-colors duration-200 ${
                          isOpen ? 'bg-accent text-white' : 'bg-ink/10 text-ink/60 group-hover:bg-ink/15'
                        }`}
                      >
                        {isOpen ? (
                          <Minus className="h-3 w-3" strokeWidth={2.6} aria-hidden="true" />
                        ) : (
                          <Plus className="h-3 w-3" strokeWidth={2.6} aria-hidden="true" />
                        )}
                      </span>
                    </button>
                  </h3>
                  <div
                    id={answerId}
                    role="region"
                    aria-labelledby={questionId}
                    hidden={!isOpen}
                    className="faq-panel px-5 pb-4"
                  >
                    <p className="rounded-xl bg-surface p-4 text-sm leading-relaxed text-ink/75">
                      {item.answer}
                    </p>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </div>

      {actions.length > 0 ? (
        <div className="mx-auto mt-8 flex max-w-2xl flex-wrap items-center justify-center gap-x-6 gap-y-2">
          {actions.map((action) => (
            <Link
              key={action.href}
              href={action.href}
              className="link-underline link-nudge text-sm font-semibold text-ink"
            >
              {action.label}
              <ArrowRight className="h-3.5 w-3.5" strokeWidth={2.4} aria-hidden="true" />
            </Link>
          ))}
        </div>
      ) : null}
    </div>
  )
}
