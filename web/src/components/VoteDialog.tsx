// The Readers' Choice vote, in a pop-up over the board (Dec. 14: the first vote of the season was
// cast and its reader couldn't tell; the form and the thanks were lines at the top of the ballot,
// a screen or more above the button she had tapped). Tapping Vote under a deer opens this on that
// deer: the email, the code, and then an unmistakable "Your vote is in" with a tick that draws
// itself, the deer as a print, and Share. The same native modal <dialog> as a deer's own pop-up
// (DeerDialog), opened where the reader's screen is.
import { useEffect, useId, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { hostView } from "../host";
import { photoUrl } from "../storage";
import type { GalleryEntry } from "../types";
import { CropPhoto } from "./CropPhoto";

export function VoteDialog({
  entry,
  title,
  cast = false,
  onClose,
  children,
}: {
  entry: GalleryEntry;
  title: string;
  // The vote is in: the print wears its tick.
  cast?: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    dialog.showModal();
    // showModal puts focus on Close; the reader came to type an email address.
    dialog.querySelector<HTMLInputElement>("input[type=email]")?.focus();
    let gone = false;
    hostView().then((view) => {
      if (gone || !view) return;
      dialog.style.setProperty("--view-h", `${view.height}px`);
      dialog.style.marginTop = `${Math.max(0, -view.top) + 16}px`;
      dialog.style.marginBottom = "auto";
    });
    return () => {
      gone = true;
      if (dialog.open) dialog.close();
    };
  }, []);

  // The thanks is announced, and read from its heading, when the vote lands.
  useEffect(() => {
    if (!cast) return;
    if (ref.current) ref.current.scrollTop = 0;
    heading.current?.focus();
  }, [cast]);

  return createPortal(
    <dialog
      ref={ref}
      className={cast ? "deer-dialog vote-dialog vote-dialog-cast" : "deer-dialog vote-dialog"}
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(e) => {
        e.stopPropagation();
        if (e.target === e.currentTarget) e.currentTarget.close();
      }}
    >
      <div className="deer-dialog-bar">
        <button type="button" className="deer-dialog-close" aria-label="Close" onClick={() => ref.current?.close()}>
          ×
        </button>
      </div>
      <div className="vote-dialog-body">
        <div className="vote-print">
          <CropPhoto src={photoUrl(entry.photo_id, "thumb")} alt="" />
          {cast && (
            <svg className="vote-tick" viewBox="0 0 64 64" aria-hidden="true" focusable="false">
              <circle className="vote-tick-disc" cx="32" cy="32" r="30" />
              <path className="vote-tick-mark" d="M18 33.5 28 43l18-21" />
            </svg>
          )}
        </div>
        <div className="vote-dialog-words">
          <h2 id={titleId} ref={heading} tabIndex={-1} className="vote-dialog-title">
            {title}
          </h2>
          {children}
        </div>
      </div>
    </dialog>,
    document.body,
  );
}
