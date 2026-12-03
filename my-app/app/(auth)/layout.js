import Logo from '@/components/Logo'
import AuthAside from './AuthAside'

// Two panels: the branded visual takes the left from lg up and the form fills
// the right on a narrow column. On mobile the form comes first and the visual
// stacks under it, so the primary task is always reached first. The logo sits
// above the form so a signed-out visitor always knows the product.
export default function AuthLayout({ children }) {
  return (
    <div className="flex min-h-dvh flex-col overflow-x-clip bg-surface lg:flex-row">
      <section className="order-1 flex flex-1 flex-col items-center justify-center px-6 py-12 sm:px-10 lg:order-2 lg:max-w-xl lg:px-16">
        <div className="w-full max-w-sm">
          <div className="mb-8">
            <Logo />
          </div>
          {children}
        </div>
      </section>

      <AuthAside />
    </div>
  )
}
