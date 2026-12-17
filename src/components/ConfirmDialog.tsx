import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel: string;
  /** The action discards something; the confirm button is shown as a warning. */
  danger?: boolean;
}

type Ask = (options: ConfirmOptions) => Promise<boolean>;

const ConfirmContext = createContext<Ask>(() => Promise.resolve(false));

/** Ask the operator to confirm; resolves true only if they press the confirm button. */
export const useConfirm = (): Ask => useContext(ConfirmContext);

export const ConfirmProvider = ({ children }: { children: ReactNode }) => {
  const [options, setOptions] = useState<ConfirmOptions | null>(null);
  const resolver = useRef<(answer: boolean) => void>(() => {});
  const dialog = useRef<HTMLDialogElement>(null);

  const ask = useCallback<Ask>((next) => {
    resolver.current(false); // a second question cancels the first
    setOptions(next);
    return new Promise<boolean>((resolve) => {
      resolver.current = resolve;
    });
  }, []);

  const answer = (value: boolean) => {
    resolver.current(value);
    resolver.current = () => {};
    setOptions(null);
  };

  // the native modal dialog traps focus and closes on Escape
  useEffect(() => {
    const element = dialog.current;
    if (!options || !element || element.open) return;
    if (typeof element.showModal === 'function') element.showModal();
    else element.setAttribute('open', '');
  }, [options]);

  return (
    <ConfirmContext.Provider value={ask}>
      {children}
      {options && (
        <dialog
          ref={dialog}
          className="confirm-dialog"
          aria-labelledby="confirm-title"
          onCancel={(e) => {
            e.preventDefault();
            answer(false);
          }}
          onClick={(e) => e.target === dialog.current && answer(false)}
        >
          <div className="confirm-body">
            <h3 id="confirm-title">{options.title}</h3>
            <p>{options.message}</p>
            <div className="confirm-actions">
              <button type="button" className="btn btn-outline" onClick={() => answer(false)} autoFocus>
                Cancel
              </button>
              <button
                type="button"
                className={`btn ${options.danger ? 'btn-danger' : 'btn-primary'}`}
                onClick={() => answer(true)}
              >
                {options.confirmLabel}
              </button>
            </div>
          </div>
        </dialog>
      )}
    </ConfirmContext.Provider>
  );
};
