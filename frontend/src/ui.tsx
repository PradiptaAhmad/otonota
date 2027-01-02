import { useEffect, useRef } from 'react';
import { ArrowUpRight, X, UserRoundCog } from 'lucide-react';
import type { InputHTMLAttributes, ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';

export function Tile({ i: I = UserRoundCog, c = '' }: { i?: LucideIcon; c?: string }) {
  return (
    <span className={'tile ' + c}>
      <I size={19} />
    </span>
  );
}
export function Label({ title, sub }: { title: string; sub: string }) {
  return (
    <div className="flex-1 min-w-0 wrap-anywhere">
      <strong>{title}</strong>
      {sub && <small>{sub}</small>}
    </div>
  );
}
export function Heading({ title, sub, children }: { title: string; sub: string; children: ReactNode }) {
  return (
    <div className="heading">
      <div>
        <h1>{title}</h1>
        <p>{sub}</p>
      </div>
      {children}
    </div>
  );
}
interface ModalProps {
  title: string;
  close: () => void;
  error?: string;
  children: ReactNode;
}

export function Modal({ title, close, error, children }: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => e.target === ref.current && close()}
    >
      <div className="pad stack">
        <div className="row spread">
          <h2>{title}</h2>
          <button aria-label="Tutup" className="icon" onClick={close}>
            <X />
          </button>
        </div>
        {children}
        {error && (
          <p
            role="alert"
            className="error"
            ref={(n) => {
              n?.scrollIntoView({ block: 'nearest' });
            }}
          >
            {error}
          </p>
        )}
      </div>
    </dialog>
  );
}
export function Field({ label, ...rest }: InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return (
    <label>
      {label}
      <input {...rest} />
    </label>
  );
}
interface StatProps {
  label: string;
  value: string | number;
  sub: string;
  icon: LucideIcon;
  tone: string;
  onClick?: () => void;
}

export function Stat({ label, value, sub, icon, tone, onClick }: StatProps) {
  const Card = onClick ? 'button' : 'div';
  return (
    <Card className="card stat flex" onClick={onClick}>
      <span className="row">
        <Tile i={icon} c={tone} />
        {label}
        {onClick && <ArrowUpRight className="jump" />}
      </span>
      <strong>{value}</strong>
      <small>{sub}</small>
    </Card>
  );
}
