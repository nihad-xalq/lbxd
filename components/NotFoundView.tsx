import Link from "next/link";
import { Signature } from "@/components/Signature";

const EXAMPLE = "weristnihad";

export function NotFoundView({
  eyebrow = "Empty wall",
  title = "Nothing hung here.",
  text = "This path never opened a diary, or the hanging was taken down. The entrance still has every room you need.",
}: {
  eyebrow?: string;
  title?: string;
  text?: string;
}) {
  return (
    <div className="salon lost-page">
      <header className="bar">
        <Link className="brand" href="/">
          Salon
        </Link>
        <a className="external" href="/archive">
          Archive
        </a>
      </header>

      <main className="lost flex flex-row justify-center items-center">
        <div className="lost-copy">
          <p className="eyebrow">{eyebrow}</p>
          <p className="lost-brand" aria-hidden="true">
            Salon
          </p>
          <h1>{title}</h1>
          <p className="lede">{text}</p>
          <div className="lost-actions">
            <Link className="lost-primary" href="/">
              Return to the entrance
            </Link>
            <Link className="lost-secondary" href={`/u/${EXAMPLE}`}>
              See a public diary
            </Link>
          </div>
        </div>

        <div className="lost-rail" aria-hidden="true">
          <img src="/not-found.gif" width={800} height={500} className="w-full h-full object-cover rounded-2xl" />
        </div>
      </main>

      <footer className="colophon">
        <Signature />
      </footer>
    </div>
  );
}
