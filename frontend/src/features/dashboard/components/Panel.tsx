/* A dashboard card: title, a link to the full page, and a body that scrolls instead of stretching its row. */
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { cn } from '@/lib/cn';
import { t } from '@/lib/i18n';

export function Panel({
  title,
  to,
  action,
  className,
  children,
}: {
  title: string;
  /** The feature's own page, for the full view. */
  to?: string;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section
      className={cn(
        'flex max-h-[420px] min-w-0 flex-col rounded-[14px] bg-surface shadow-[0_0_0_1px_var(--line-strong)]',
        className,
      )}
      aria-label={title}
    >
      <header className="flex flex-wrap items-center gap-2 px-4 pt-3 pb-2">
        <h2 className="m-0 mr-auto text-d13 font-semibold">{title}</h2>
        {action}
        {to && (
          <Link to={to} className="text-d12 whitespace-nowrap text-mute">
            {t('See all')}
          </Link>
        )}
      </header>
      <div className="min-h-0 flex-1 overflow-auto px-4 pb-3">{children}</div>
    </section>
  );
}

export const Nothing = ({ children }: { children: ReactNode }) => (
  <p className="m-0 py-3 text-d13 text-mute">{children}</p>
);
