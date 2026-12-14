// Readers' Choice, Dec. 14–18: the finalists, and a vote for one of them. A reader taps Vote
// under a deer, gives an email address, types the 6-digit code the address receives, and the
// vote is cast (`cast_vote`: one per person, finalists only, no throwaway inboxes; the database
// says so in plain English when it refuses). The sign-in lives in this tab only (sessionStorage).
// After voting closes the finalists stay up, without buttons, until the winners are announced.
// The email, the code and the thanks are a pop-up over the deer being voted for (VoteDialog), so
// each step is where the reader is looking, and a vote that's in can't be missed.
import { useEffect, useState, type FormEvent } from "react";
import { track } from "../analytics";
import { castVote, loadBlockedDomains, loadMyVote } from "../data";
import { apLastDay, apDate } from "../format";
import { supabase } from "../supabase";
import type { GalleryEntry, Season, Sponsor } from "../types";
import { DeerViewer } from "./DeerViewer";
import { EntryCard } from "./EntryCard";
import { PackedWall } from "./PackedWall";
import { ShareButton } from "./ShareButton";
import { SponsorCredit } from "./SponsorCredit";
import { VoteDialog } from "./VoteDialog";

// "refused": the code was good but the vote wasn't taken (this inbox has voted already).
type Step = "pick" | "email" | "code" | "done" | "refused";

// The full stop after a name, unless the name brings its own ("Dale K.").
const stop = (name: string) => (name.trim().endsWith(".") ? "" : ".");

export function ReadersChoice({
  season,
  finalists,
  presenting,
  storyFacts,
}: {
  season: Season;
  finalists: GalleryEntry[];
  presenting: Sponsor | undefined;
  storyFacts: Parameters<typeof EntryCard>[0]["storyFacts"];
}) {
  const open = season.phase === "voting";
  const [myVote, setMyVote] = useState<string | null | undefined>(undefined);
  const [chosen, setChosen] = useState<GalleryEntry | null>(null);
  const [step, setStep] = useState<Step>("pick");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [newsletter, setNewsletter] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [blocked, setBlocked] = useState<string[]>([]);

  // A reader who already voted in this tab sees their vote, not the buttons.
  useEffect(() => {
    let live = true;
    const read = async () => {
      const { data } = await supabase.auth.getSession();
      if (!live) return;
      if (!data.session) return setMyVote(null);
      setMyVote(await loadMyVote(season.id).catch(() => null));
    };
    read();
    loadBlockedDomains().then((d) => live && setBlocked(d), () => undefined);
    return () => {
      live = false;
    };
  }, [season.id]);

  const fail = (err: unknown) => {
    const message = (err as Error).message || "";
    // The database's own refusals are written for readers; anything else gets a plain retry line.
    setError(/^[A-Z][^{}<>]*[.!]$/.test(message) ? message : "That didn't go through. Try again in a moment.");
  };

  const pick = (entry: GalleryEntry) => {
    setChosen(entry);
    setError(null);
    setCode("");
    setStep("email");
    track("Vote Started");
  };

  const sendCode = async (event: FormEvent) => {
    event.preventDefault();
    const address = email.trim().toLowerCase();
    if (blocked.includes(address.split("@")[1] ?? "")) {
      setError("Vote with a personal or work email address, not a temporary one.");
      return;
    }
    setBusy(true);
    setError(null);
    const { error } = await supabase.auth.signInWithOtp({ email: address, options: { shouldCreateUser: true } });
    setBusy(false);
    if (error) return fail(error);
    setStep("code");
  };

  const confirm = async (event: FormEvent) => {
    event.preventDefault();
    if (!chosen) return;
    setBusy(true);
    setError(null);
    const { error } = await supabase.auth.verifyOtp({ email: email.trim().toLowerCase(), token: code.trim(), type: "email" });
    if (error) {
      setBusy(false);
      return fail(error);
    }
    try {
      await castVote(chosen.id, newsletter);
      track("Vote Cast");
      setMyVote(chosen.id);
      setStep("done");
    } catch (err) {
      // Already voted (another spelling of the same inbox, or an earlier tab): say so, and show it.
      fail(err);
      setMyVote(await loadMyVote(season.id).catch(() => null));
      setStep("refused");
    }
    setBusy(false);
  };

  const votedFor = myVote ? finalists.find((f) => f.id === myVote) : undefined;

  return (
    <section className="ballot" id="ballot" aria-labelledby="ballot-heading">
      <div className="ballot-head">
        <h2 id="ballot-heading">Readers’ Choice</h2>
        {presenting && <SponsorCredit sponsor={presenting} placement="award-filter" lead="Grand prize from" />}
        <p className="ballot-intro">
          {open ? (
            <>
              Our staff picked {finalists.length === 1 ? "one finalist" : `these ${finalists.length} finalists`}. Vote for
              your favorite by {apLastDay(season.voting_close_at)}: one vote per person, confirmed by email, and we never
              publish or share your address.
            </>
          ) : (
            <>Voting has closed. The winner will be announced {apDate(season.winners_at)}.</>
          )}
        </p>
        {votedFor && (
          <p className="ballot-done" role="status">
            <svg viewBox="0 0 64 64" aria-hidden="true" focusable="false">
              <circle cx="32" cy="32" r="30" />
              <path d="M18 33.5 28 43l18-21" />
            </svg>
            <span>
              Your vote is in: <strong>{votedFor.hunter_name}</strong>
              {stop(votedFor.hunter_name)} Thanks for voting.
            </span>
          </p>
        )}
      </div>

      {chosen && step !== "pick" && (open || step === "done") && (
        <VoteDialog
          entry={chosen}
          cast={step === "done"}
          title={step === "done" ? "Your vote is in" : step === "refused" ? "That vote wasn’t counted" : `Vote for ${chosen.hunter_name}`}
          onClose={() => {
            setStep("pick");
            setError(null);
          }}
        >
          {step === "email" && (
            <form className="ballot-form" onSubmit={sendCode}>
              <p className="vote-steps">Step 1 of 2</p>
              <label>
                Your email
                <input type="email" required autoComplete="email" autoFocus value={email} onChange={(e) => setEmail(e.target.value)} />
                <span className="hint">We’ll send a 6-digit code to confirm it’s you. One vote per person.</span>
              </label>
              <label className="check">
                <input type="checkbox" checked={newsletter} onChange={(e) => setNewsletter(e.target.checked)} />
                <span>Sign me up for Wausau Pilot &amp; Review’s free newsletter</span>
              </label>
              {error && (
                <p className="error" role="alert">
                  {error}
                </p>
              )}
              <div className="actions">
                <button type="submit" className="button button-blaze" disabled={busy}>
                  {busy ? "Sending the code…" : "Send me a code"}
                </button>
                <button type="button" className="link-button" onClick={() => setStep("pick")}>
                  Cancel
                </button>
              </div>
            </form>
          )}

          {step === "code" && (
            <form className="ballot-form" onSubmit={confirm}>
              <p className="vote-steps">Step 2 of 2 · Your vote isn’t in yet</p>
              <label>
                The 6-digit code we sent to {email.trim()}
                <input
                  required
                  autoFocus
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="\d{6}"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                />
                <span className="hint">Check your spam folder if it hasn’t arrived in a minute.</span>
              </label>
              {error && (
                <p className="error" role="alert">
                  {error}
                </p>
              )}
              <div className="actions">
                <button type="submit" className="button button-blaze" disabled={busy}>
                  {busy ? "Casting your vote…" : "Cast my vote"}
                </button>
                <button type="button" className="link-button" onClick={() => setStep("email")}>
                  Use a different email
                </button>
              </div>
            </form>
          )}

          {step === "done" && (
            <div className="vote-thanks" role="status">
              <p className="vote-thanks-for">
                You voted for <strong>{chosen.hunter_name}</strong>
                {stop(chosen.hunter_name)} Thanks for voting.
              </p>
              <p>
                Voting closes {apLastDay(season.voting_close_at)}, and we’ll announce the winner {apDate(season.winners_at)}.
              </p>
              <p className="vote-thanks-share">Want this deer to win? Share it, and ask your friends to vote.</p>
              <div className="actions">
                <ShareButton entry={chosen} />
                <button type="button" className="button" onClick={() => setStep("pick")}>
                  Back to the board
                </button>
              </div>
            </div>
          )}

          {step === "refused" && (
            <div className="vote-thanks">
              <p className="error" role="alert">
                {error}
              </p>
              {votedFor && (
                <p>
                  Your vote is in for <strong>{votedFor.hunter_name}</strong>
                  {stop(votedFor.hunter_name)}
                </p>
              )}
              <div className="actions">
                <button type="button" className="button" onClick={() => setStep("pick")}>
                  Back to the board
                </button>
              </div>
            </div>
          )}
        </VoteDialog>
      )}

      {/* The pop-up steps through the finalists. */}
      {/* While the reader can still vote, a finalist's own pop-up offers the vote under its story. */}
      <DeerViewer
        items={finalists.map((entry) => ({
          entry,
          action: open && myVote === null ? { label: "Vote for this deer", run: () => pick(entry) } : undefined,
        }))}
        share
        storyFacts={storyFacts}
      >
        <PackedWall>
          {finalists.map((entry) => (
            <div key={entry.id} className={myVote === entry.id ? "finalist finalist-mine" : "finalist"}>
              <EntryCard entry={entry} share storyFacts={storyFacts} />
              {open && myVote === null && (
                <button
                  type="button"
                  className="button button-blaze"
                  aria-label={`Vote for ${entry.hunter_name}`}
                  onClick={() => pick(entry)}
                  disabled={busy}
                >
                  Vote<span className="vote-long"> for this deer</span>
                </button>
              )}
              {myVote === entry.id && <p className="finalist-voted">Your vote</p>}
            </div>
          ))}
        </PackedWall>
      </DeerViewer>
    </section>
  );
}
